import passport from 'passport';
import ServiceFactory from '../services/ServiceFactory.js';
import { AltArtError, MaxCodesPerRequest } from '../services/AltArtService.js';
import multer from 'multer';
import { AltArtImageError, newPublicId, prepareArtImage } from '../altArtImages.js';
import {
    ImageMessages,
    MaxAltArtBytes,
    MaxMessageLength,
    MaxNoteLength,
    isLandscape
} from '../../shared/altArts.js';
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
const MaxReasonLength = 200;
const MaxCodeInputLength = 40;
const MaxPageSize = 50;
const DefaultPageSize = 10;

const ArtStatuses = ['draft', 'active', 'retired'];
const GrantStatuses = ['waiting', 'unused', 'redeemed', 'expired', 'revoked'];
const GrantMethods = ['direct', 'code'];

const RedeemFailure = 'Code not valid';
const AlreadyOwned = 'You already have this art. The code is still unused.';

const authenticate = passport.authenticate('jwt', { session: false });

export const canManage = (user) => !!user?.permissions?.canManageAltArts;
export const canAddAccounts = (user) => canManage(user) && !!user?.permissions?.canManageUsers;

function requirePermission(check) {
    return (req, res, next) => {
        if (!check(req.user)) {
            return res.status(403).send({ success: false, message: 'Forbidden' });
        }

        next();
    };
}

const requireManager = requirePermission(canManage);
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
            description: description || null,
            artist: artist || null,
            occasionEventId,
            occasionText
        }
    };
}

export function readSendOptions(body = {}) {
    const { expiresAt, error } = readExpiry(body.expiresAt);
    if (error) {
        return { error };
    }

    const note = readText(body.note, MaxNoteLength);
    if (note === undefined) {
        return { error: `The admin note can be at most ${MaxNoteLength} characters` };
    }

    const message = readText(body.message, MaxMessageLength);
    if (message === undefined) {
        return { error: `The message can be at most ${MaxMessageLength} characters` };
    }

    return { options: { expiresAt, note: note || null, message: message || null } };
}

function readUsernames(value) {
    if (Array.isArray(value)) {
        return value.filter((name) => typeof name === 'string');
    }

    return typeof value === 'string' ? value.split(/[\n,]/) : [];
}

const readUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MaxAltArtBytes, files: 1, fields: 20, fieldSize: 4000 }
}).single('image');

// The art's details and its image come in one multipart form, so nothing is stored until both
// are good
function readArtForm(req, res, next) {
    readUpload(req, res, (err) => {
        if (err) {
            const message =
                err.code === 'LIMIT_FILE_SIZE'
                    ? ImageMessages.fileTooLarge
                    : 'The form could not be read';

            return res.status(400).send({ success: false, message });
        }

        next();
    });
}

export const init = function (server) {
    const configService = ServiceFactory.configService();
    const altArtService = ServiceFactory.altArtService(configService);
    const altArtEmailService = ServiceFactory.altArtEmailService(configService);
    const storage = ServiceFactory.altArtStorageService(configService);

    if (!storage.isEnabled) {
        logger.warn('Alt-art S3 storage is not configured, so alt-art images are kept here only');
    }

    const fail = (res, err, fallback) => {
        if (err instanceof AltArtError || err instanceof AltArtImageError) {
            return res.status(400).send({ success: false, message: err.message });
        }

        logger.error('%s %s', fallback, err);
        res.status(500).send({ success: false, message: fallback });
    };

    const withImageUrl = (art) => art && { ...art, imageUrl: storage.imageUrl(art.publicId) };

    // The card's type, once the card and the occasion are known to be good, so no image work is
    // wasted on an art that can't be saved
    const checkArt = async (art) => {
        const cardType = await altArtService.checkCardCode(art.cardCode);
        await altArtService.resolveOccasion(art);

        return cardType;
    };

    const storeImages = async (file, cardType) => {
        const { full, small, width, height } = await prepareArtImage(file?.buffer, cardType);
        const publicId = newPublicId();
        await storage.save(publicId, { full, small });

        return { publicId, width, height };
    };

    // The images are stored before the art is saved, and deleted again if it can't be
    const saveWithImages = async (images, save) => {
        try {
            return await save();
        } catch (err) {
            await storage.delete(images.publicId);
            throw err;
        }
    };

    server.get(
        '/api/alt-arts',
        authenticate,
        requireManager,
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

            res.send({ success: true, data: { arts: arts.map(withImageUrl), total, pageSize } });
        })
    );

    server.get(
        '/api/alt-arts/options',
        authenticate,
        requireManager,
        wrapAsync(async (req, res) => {
            const statuses = req.query.status === 'active' ? ['active'] : undefined;

            res.send({ success: true, data: await altArtService.getArtOptions({ statuses }) });
        })
    );

    server.get(
        '/api/alt-arts/:id',
        authenticate,
        requireManager,
        requireId,
        wrapAsync(async (req, res) => {
            const [art] = await altArtService.getArts({ id: req.params.id });
            if (!art) {
                return res.status(404).send({ success: false, message: 'That art does not exist' });
            }

            res.send({ success: true, data: withImageUrl(art) });
        })
    );

    server.post(
        '/api/alt-arts',
        authenticate,
        requireManager,
        altArtImageLimiter,
        readArtForm,
        wrapAsync(async (req, res) => {
            const { art, error } = parseArt(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            try {
                const images = await storeImages(req.file, await checkArt(art));
                const saved = await saveWithImages(images, () =>
                    altArtService.createArt({ ...art, ...images }, req.user._id)
                );

                res.send({ success: true, data: withImageUrl(saved) });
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
        readArtForm,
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
                const cardType = await checkArt(art);
                if (!req.file) {
                    if (isLandscape(cardType) !== isLandscape(existing.cardType)) {
                        throw new AltArtImageError(ImageMessages.wrongOrientation);
                    }

                    const saved = await altArtService.updateArt(req.params.id, art, req.user._id);

                    return res.send({ success: true, data: withImageUrl(saved) });
                }

                const images = await storeImages(req.file, cardType);
                const saved = await saveWithImages(images, () =>
                    altArtService.updateArt(req.params.id, { ...art, ...images }, req.user._id)
                );

                // Drafts are in no game and owned by no one, so the old image can go at once
                await storage.delete(existing.publicId);

                res.send({ success: true, data: withImageUrl(saved) });
            } catch (err) {
                fail(res, err, 'An error occurred saving the art');
            }
        })
    );

    server.delete(
        '/api/alt-arts/:id',
        authenticate,
        requireManager,
        requireId,
        wrapAsync(async (req, res) => {
            try {
                await storage.delete(await altArtService.deleteArt(req.params.id));

                res.send({ success: true });
            } catch (err) {
                fail(res, err, 'An error occurred deleting the art');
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
                        data: withImageUrl(
                            await altArtService.setArtStatus(req.params.id, status, req.user._id)
                        )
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
                        unverified: result.unverified.map((user) => user.username),
                        disabled: result.disabled.map((user) => user.username),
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
            const { options, error } = readSendOptions(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            try {
                const send = await altArtService.createSend(
                    req.params.id,
                    readUsernames(req.body.usernames),
                    options,
                    req.user._id
                );
                altArtService.startSend(send._id);

                res.send({ success: true, data: send });
            } catch (err) {
                fail(res, err, 'An error occurred sending the art');
            }
        })
    );

    server.get(
        '/api/alt-arts/:id/recipients/eligible',
        authenticate,
        requireAccountSender,
        requireId,
        wrapAsync(async (req, res) => {
            res.send({
                success: true,
                data: await altArtService.getEligibleRecipients(req.params.id)
            });
        })
    );

    server.post(
        '/api/alt-arts/:id/email-preview',
        authenticate,
        requireManager,
        requireId,
        wrapAsync(async (req, res) => {
            const { options, error } = readSendOptions(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            const art = await altArtService.getArt(req.params.id);
            if (!art) {
                return res.status(404).send({ success: false, message: 'That art does not exist' });
            }

            const { subject, html } = altArtEmailService.render({
                username: req.user.username,
                art,
                expiresAt: options.expiresAt,
                message: options.message
            });

            res.send({ success: true, data: { subject, html } });
        })
    );

    server.get(
        '/api/alt-art-sends',
        authenticate,
        requireManager,
        wrapAsync(async (req, res) => {
            if (req.query.active) {
                const keep = (typeof req.query.keep === 'string' ? req.query.keep.split(',') : [])
                    .filter((id) => IdPattern.test(id))
                    .slice(0, MaxPageSize);

                return res.send({
                    success: true,
                    data: { sends: await altArtService.getSends({ active: true, keep }) }
                });
            }

            const { pageSize, limit, offset } = readPaging(req.query);
            const [sends, total] = await Promise.all([
                altArtService.getSends({ limit, offset }),
                altArtService.countSends()
            ]);

            res.send({ success: true, data: { sends, total, pageSize } });
        })
    );

    server.post(
        '/api/alt-art-sends/:id/retry',
        authenticate,
        requireAccountSender,
        requireId,
        wrapAsync(async (req, res) => {
            try {
                const send = await altArtService.retrySend(req.params.id);
                altArtService.startSend(send._id);

                res.send({ success: true, data: send });
            } catch (err) {
                fail(res, err, 'An error occurred retrying the send');
            }
        })
    );

    server.post(
        '/api/alt-art-sends/:id/retry-emails',
        authenticate,
        requireAccountSender,
        requireId,
        wrapAsync(async (req, res) => {
            const grantIds = await altArtService.retrySendEmails(req.params.id);
            altArtEmailService.enqueue(grantIds);

            res.send({ success: true, data: { retried: grantIds.length } });
        })
    );

    server.post(
        '/api/alt-arts/:id/codes',
        authenticate,
        requireManager,
        requireId,
        wrapAsync(async (req, res) => {
            const count = Number(req.body.count);
            const { options, error } = readSendOptions(req.body);
            const lockedUsername = readText(req.body.lockedUsername, MaxNameLength);
            if (error || lockedUsername === undefined) {
                return res.status(400).send({
                    success: false,
                    message: error || `The username can be at most ${MaxNameLength} characters`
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
                    { ...options, lockedUsername: lockedUsername || undefined },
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
        requireManager,
        wrapAsync(async (req, res) => {
            const artId = IdPattern.test(req.query.art ?? '') ? req.query.art : null;

            res.send({ success: true, data: await altArtService.getGrantTotals(artId) });
        })
    );

    server.get(
        '/api/alt-art-grants',
        authenticate,
        requireManager,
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
