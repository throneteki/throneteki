import passport from 'passport';
import ServiceFactory from '../services/ServiceFactory.js';
import { AltArtError, MaxCodesPerRequest } from '../services/AltArtService.js';
import {
    AltArtImageError,
    loadArtImage,
    newPublicId,
    readImageUrl,
    saveArtImage
} from '../altArtImages.js';
import {
    altArtImageLimiter,
    altArtRedeemIpLimiter,
    altArtRedeemUserLimiter
} from '../rateLimits.js';
import logger from '../log.js';
import { wrapAsync } from '../util.js';

const IdPattern = /^\d{1,18}$/;
const CardCodePattern = /^[a-z0-9]{1,20}$/i;
const MaxNameLength = 60;
const MaxOccasionLength = 80;
const MaxDescriptionLength = 140;
const MaxNoteLength = 200;
const MaxReasonLength = 200;
const MaxCodeInputLength = 40;
const MaxPageSize = 50;
const DefaultPageSize = 10;

const ArtStatuses = ['draft', 'active', 'retired'];
const GrantStatuses = ['waiting', 'unused', 'redeemed', 'expired', 'revoked'];
const GrantMethods = ['direct', 'code'];

const RedeemFailure = 'Code not valid';
const AlreadyOwned = 'You already have this art. The code is still unused.';
const DefaultImageDir = 'public/img/alt-arts';

const authenticate = passport.authenticate('jwt', { session: false });

export const canManage = (user) => !!user?.permissions?.canManageAltArts;
export const canSend = (user) => canManage(user) || !!user?.permissions?.canSendAltArts;
export const canAddAccounts = (user) => canSend(user) && !!user?.permissions?.canManageUsers;

function requirePermission(check) {
    return (req, res, next) => {
        if (!check(req.user)) {
            return res.status(403).send({ success: false, message: 'Forbidden' });
        }

        next();
    };
}

const requireManager = requirePermission(canManage);
const requireSender = requirePermission(canSend);
const requireAccountSender = requirePermission(canAddAccounts);

function requireId(req, res, next) {
    if (!IdPattern.test(req.params.id)) {
        return res.status(404).send({ success: false, message: 'Not found' });
    }

    next();
}

// A comma-separated list, keeping only the allowed values; none means no filter
export function readList(value, allowed) {
    if (typeof value !== 'string') {
        return undefined;
    }

    const list = [...new Set(value.split(','))].filter((item) => allowed.includes(item));

    return list.length > 0 && list.length < allowed.length ? list : undefined;
}

export function readPaging(query) {
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const pageSize = Math.min(
        MaxPageSize,
        Math.max(1, Number.parseInt(query.pageSize, 10) || DefaultPageSize)
    );

    return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize };
}

export function readSearch(value) {
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, 30) : undefined;
}

function readText(value, maxLength) {
    if (value === undefined || value === null) {
        return '';
    }

    return typeof value === 'string' && value.trim().length <= maxLength ? value.trim() : undefined;
}

export function readExpiry(value, now = new Date()) {
    if (value === undefined || value === null || value === '') {
        return { expiresAt: null };
    }

    const date = typeof value === 'string' ? new Date(value) : undefined;
    if (!date || isNaN(date)) {
        return { error: 'The expiry is not a valid date' };
    }

    if (date <= now) {
        return { error: 'The expiry must be in the future' };
    }

    return { expiresAt: date };
}

export function parseArt(body = {}) {
    const cardCode = typeof body.cardCode === 'string' ? body.cardCode.trim() : '';
    if (!CardCodePattern.test(cardCode)) {
        return { error: 'Choose a card' };
    }

    const url = readImageUrl(body.sourceUrl);
    if (!url) {
        return { error: 'The image URL must be a web address' };
    }

    const description = readText(body.description, MaxDescriptionLength);
    if (description === undefined) {
        return {
            error: `The description can be at most ${MaxDescriptionLength} characters`
        };
    }

    const artist = readText(body.artist, MaxNameLength);
    if (artist === undefined) {
        return { error: `The artist's name can be at most ${MaxNameLength} characters` };
    }

    let occasionEventId = null;
    let occasionText = null;
    if (
        body.occasionEventId !== undefined &&
        body.occasionEventId !== null &&
        body.occasionEventId !== ''
    ) {
        if (!IdPattern.test(String(body.occasionEventId))) {
            return { error: 'That event does not exist' };
        }

        occasionEventId = String(body.occasionEventId);
    } else {
        occasionText = readText(body.occasionText, MaxOccasionLength);
        if (!occasionText) {
            return {
                error: `Give the occasion: an event, or up to ${MaxOccasionLength} characters`
            };
        }
    }

    return {
        art: {
            cardCode,
            sourceUrl: url.href,
            description: description || null,
            artist: artist || null,
            occasionEventId,
            occasionText
        }
    };
}

function readUsernames(value) {
    if (Array.isArray(value)) {
        return value.filter((name) => typeof name === 'string');
    }

    return typeof value === 'string' ? value.split(/[\n,]/) : [];
}

export const init = function (server) {
    const configService = ServiceFactory.configService();
    const altArtService = ServiceFactory.altArtService(configService);
    const altArtEmailService = ServiceFactory.altArtEmailService(configService);
    const imageDir = configService.getValue('altArts')?.imageDir || DefaultImageDir;

    const fail = (res, err, fallback) => {
        if (err instanceof AltArtError || err instanceof AltArtImageError) {
            return res.status(400).send({ success: false, message: err.message });
        }

        logger.error('%s %s', fallback, err);
        res.status(500).send({ success: false, message: fallback });
    };

    const loadImage = async (art) => {
        const cardType = await altArtService.getCardType(art.cardCode);
        if (!cardType) {
            throw new AltArtError('That card does not exist');
        }

        if (cardType === 'title') {
            throw new AltArtError("Title cards can't have alt art");
        }

        return loadArtImage(art.sourceUrl, cardType);
    };

    const storeImage = async (art) => {
        const { image, width, height } = await loadImage(art);
        const publicId = newPublicId();
        await saveArtImage(imageDir, publicId, image);

        return { ...art, publicId, width, height, imageFetchedAt: new Date() };
    };

    server.get(
        '/api/alt-arts',
        authenticate,
        requireSender,
        wrapAsync(async (req, res) => {
            const { pageSize, limit, offset } = readPaging(req.query);
            const filters = {
                statuses: readList(req.query.statuses, ArtStatuses),
                search: readSearch(req.query.search)
            };

            const [arts, total] = await Promise.all([
                altArtService.getArts(filters, { limit, offset }),
                altArtService.countArts(filters)
            ]);

            res.send({ success: true, data: { arts, total, pageSize } });
        })
    );

    server.get(
        '/api/alt-arts/options',
        authenticate,
        requireSender,
        wrapAsync(async (req, res) => {
            const statuses = req.query.status === 'active' ? ['active'] : undefined;

            res.send({ success: true, data: await altArtService.getArtOptions({ statuses }) });
        })
    );

    server.get(
        '/api/alt-arts/:id',
        authenticate,
        requireSender,
        requireId,
        wrapAsync(async (req, res) => {
            const [art] = await altArtService.getArts({ id: req.params.id });
            if (!art) {
                return res.status(404).send({ success: false, message: 'That art does not exist' });
            }

            res.send({ success: true, data: art });
        })
    );

    server.post(
        '/api/alt-arts/image-preview',
        authenticate,
        requireManager,
        altArtImageLimiter,
        wrapAsync(async (req, res) => {
            const cardCode = typeof req.body.cardCode === 'string' ? req.body.cardCode : '';
            if (!CardCodePattern.test(cardCode)) {
                return res.status(400).send({ success: false, message: 'Choose a card first' });
            }

            try {
                const { image, width, height } = await loadImage({
                    cardCode,
                    sourceUrl: req.body.url
                });

                res.set('Cache-Control', 'no-store').send({
                    success: true,
                    data: {
                        image: `data:image/png;base64,${image.toString('base64')}`,
                        width,
                        height
                    }
                });
            } catch (err) {
                fail(res, err, 'An error occurred loading the image');
            }
        })
    );

    server.post(
        '/api/alt-arts',
        authenticate,
        requireManager,
        altArtImageLimiter,
        wrapAsync(async (req, res) => {
            const { art, error } = parseArt(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            try {
                const saved = await altArtService.createArt(await storeImage(art), req.user._id);

                res.send({ success: true, data: saved });
            } catch (err) {
                fail(res, err, 'An error occurred saving the art');
            }
        })
    );

    server.put(
        '/api/alt-arts/:id',
        authenticate,
        requireManager,
        requireId,
        altArtImageLimiter,
        wrapAsync(async (req, res) => {
            const { art, error } = parseArt(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            const existing = await altArtService.getArt(req.params.id);
            if (!existing) {
                return res.status(404).send({ success: false, message: 'Not found' });
            }

            if (existing.status !== 'draft') {
                return res
                    .status(400)
                    .send({ success: false, message: 'Only draft arts can be edited' });
            }

            try {
                const imageChanged =
                    art.sourceUrl !== existing.sourceUrl || art.cardCode !== existing.cardCode;
                const saved = await altArtService.updateArt(
                    req.params.id,
                    imageChanged ? await storeImage(art) : art,
                    req.user._id
                );

                res.send({ success: true, data: saved });
            } catch (err) {
                fail(res, err, 'An error occurred saving the art');
            }
        })
    );

    for (const [action, status] of [
        ['activate', 'active'],
        ['retire', 'retired']
    ]) {
        server.post(
            `/api/alt-arts/:id/${action}`,
            authenticate,
            requireManager,
            requireId,
            wrapAsync(async (req, res) => {
                try {
                    res.send({
                        success: true,
                        data: await altArtService.setArtStatus(req.params.id, status, req.user._id)
                    });
                } catch (err) {
                    fail(res, err, 'An error occurred changing the art');
                }
            })
        );
    }

    server.post(
        '/api/alt-arts/:id/grants/preview',
        authenticate,
        requireAccountSender,
        requireId,
        wrapAsync(async (req, res) => {
            try {
                const result = await altArtService.findRecipients(
                    req.params.id,
                    readUsernames(req.body.usernames)
                );

                res.send({
                    success: true,
                    data: {
                        found: result.found.map((user) => ({
                            userId: user.userId,
                            username: user.username,
                            verified: user.verified
                        })),
                        notFound: result.notFound,
                        alreadyHave: result.alreadyHave
                    }
                });
            } catch (err) {
                fail(res, err, 'An error occurred checking the usernames');
            }
        })
    );

    server.post(
        '/api/alt-arts/:id/grants',
        authenticate,
        requireAccountSender,
        requireId,
        wrapAsync(async (req, res) => {
            const { expiresAt, error } = readExpiry(req.body.expiresAt);
            const note = readText(req.body.note, MaxNoteLength);
            if (error || note === undefined) {
                return res.status(400).send({
                    success: false,
                    message: error || `The note can be at most ${MaxNoteLength} characters`
                });
            }

            try {
                const result = await altArtService.sendToUsers(
                    req.params.id,
                    readUsernames(req.body.usernames),
                    { expiresAt, note },
                    req.user._id
                );

                if (result.sent.length > 0) {
                    const art = await altArtService.getArt(req.params.id);
                    altArtEmailService
                        .sendGrantEmails(art, result.sent, expiresAt)
                        .catch((err) => logger.error('Error sending alt art emails %s', err));
                }

                res.send({
                    success: true,
                    data: {
                        sent: result.sent.map((user) => user.username),
                        notFound: result.notFound,
                        alreadyHave: result.alreadyHave
                    }
                });
            } catch (err) {
                fail(res, err, 'An error occurred sending the art');
            }
        })
    );

    server.post(
        '/api/alt-arts/:id/codes',
        authenticate,
        requireSender,
        requireId,
        wrapAsync(async (req, res) => {
            const count = Number(req.body.count);
            const { expiresAt, error } = readExpiry(req.body.expiresAt);
            const note = readText(req.body.note, MaxNoteLength);
            const lockedUsername = readText(req.body.lockedUsername, MaxNameLength);
            if (error || note === undefined || lockedUsername === undefined) {
                return res.status(400).send({
                    success: false,
                    message: error || 'Check the note and username'
                });
            }

            if (!Number.isInteger(count) || count < 1 || count > MaxCodesPerRequest) {
                return res.status(400).send({
                    success: false,
                    message: `Generate between 1 and ${MaxCodesPerRequest} codes`
                });
            }

            try {
                const codes = await altArtService.generateCodes(
                    req.params.id,
                    count,
                    { expiresAt, note, lockedUsername: lockedUsername || undefined },
                    req.user._id
                );

                res.set('Cache-Control', 'no-store').send({ success: true, data: { codes } });
            } catch (err) {
                fail(res, err, 'An error occurred generating the codes');
            }
        })
    );

    server.get(
        '/api/alt-art-grants/totals',
        authenticate,
        requireSender,
        wrapAsync(async (req, res) => {
            const artId = IdPattern.test(req.query.art ?? '') ? req.query.art : null;

            res.send({ success: true, data: await altArtService.getGrantTotals(artId) });
        })
    );

    server.get(
        '/api/alt-art-grants',
        authenticate,
        requireSender,
        wrapAsync(async (req, res) => {
            const artId = IdPattern.test(req.query.art ?? '') ? req.query.art : null;
            const { pageSize, limit, offset } = readPaging(req.query);
            const filters = {
                statuses: readList(req.query.statuses, GrantStatuses),
                methods: readList(req.query.methods, GrantMethods),
                username: readSearch(req.query.username)
            };

            const [grants, total] = await Promise.all([
                altArtService.getGrants(artId, filters, { limit, offset }),
                altArtService.countGrants(artId, filters)
            ]);

            res.send({ success: true, data: { grants, total, pageSize } });
        })
    );

    server.post(
        '/api/alt-art-grants/:id/revoke',
        authenticate,
        requireManager,
        requireId,
        wrapAsync(async (req, res) => {
            const reason = readText(req.body.reason, MaxReasonLength);
            if (!reason) {
                return res.status(400).send({
                    success: false,
                    message: `Give a reason of at most ${MaxReasonLength} characters`
                });
            }

            try {
                res.send({
                    success: true,
                    data: await altArtService.revokeGrant(req.params.id, reason, req.user._id)
                });
            } catch (err) {
                fail(res, err, 'An error occurred revoking the art');
            }
        })
    );

    server.delete(
        '/api/alt-art-grants/:id',
        authenticate,
        requireManager,
        requireId,
        wrapAsync(async (req, res) => {
            try {
                await altArtService.deleteUnusedCode(req.params.id);

                res.send({ success: true });
            } catch (err) {
                fail(res, err, 'An error occurred deleting the code');
            }
        })
    );

    const requireOwner = (req, res, next) => {
        if (req.user.username !== req.params.username) {
            return res.status(403).send({ success: false, message: 'Forbidden' });
        }

        next();
    };

    const requireVerified = (req, res, next) => {
        if (!req.user.verified) {
            return res.status(403).send({
                success: false,
                message: 'Verify your email address to redeem alt arts'
            });
        }

        next();
    };

    server.get(
        '/api/account/:username/alt-arts',
        authenticate,
        requireOwner,
        wrapAsync(async (req, res) => {
            res.send({ success: true, data: await altArtService.getCollection(req.user._id) });
        })
    );

    server.post(
        '/api/account/:username/alt-arts/redeem-code',
        authenticate,
        requireOwner,
        requireVerified,
        altArtRedeemIpLimiter,
        altArtRedeemUserLimiter,
        wrapAsync(async (req, res) => {
            const input =
                typeof req.body.code === 'string' && req.body.code.length <= MaxCodeInputLength
                    ? req.body.code
                    : '';
            const result = await altArtService.redeemCode(req.user._id, input);

            if (!result.success) {
                logger.warn(
                    'Alt art code not redeemed for %s from %s: %s',
                    req.user.username,
                    req.ip,
                    result.reason
                );

                return res.send({
                    success: false,
                    message: result.reason === 'already_owned' ? AlreadyOwned : RedeemFailure
                });
            }

            res.locals.requestSucceeded = true;
            res.send({ success: true, data: result.grant });
        })
    );

    server.post(
        '/api/account/:username/alt-arts/:id/redeem',
        authenticate,
        requireOwner,
        requireVerified,
        requireId,
        wrapAsync(async (req, res) => {
            const result = await altArtService.redeemGrant(req.user._id, req.params.id);

            if (!result.success) {
                logger.warn(
                    'Alt art grant %s not redeemed for %s: %s',
                    req.params.id,
                    req.user.username,
                    result.reason
                );

                return res.send({
                    success: false,
                    message:
                        result.reason === 'expired'
                            ? 'This art has expired'
                            : 'This art can no longer be redeemed'
                });
            }

            res.send({ success: true, data: result.grant });
        })
    );

    server.put(
        '/api/account/:username/alt-arts/in-use',
        authenticate,
        requireOwner,
        wrapAsync(async (req, res) => {
            const cardCode = typeof req.body.cardCode === 'string' ? req.body.cardCode : '';
            const grantId = req.body.grantId ? String(req.body.grantId) : null;
            if (!CardCodePattern.test(cardCode) || (grantId && !IdPattern.test(grantId))) {
                return res.status(400).send({ success: false, message: 'Choose an art' });
            }

            try {
                await altArtService.setInUse(req.user._id, cardCode, grantId);
                res.send({ success: true, data: { cardCode, grantId } });
            } catch (err) {
                fail(res, err, 'An error occurred choosing the art');
            }
        })
    );
};
