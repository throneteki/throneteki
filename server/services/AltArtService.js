import EventEmitter from 'events';
import defaultDb from '../db/index.js';
import { MaxRecipientsPerSend } from '../../shared/altArts.js';
import { codeHint, formatCode, generateCode, hashCode, normaliseCode } from '../altArtCodes.js';

const FactionNames = {
    baratheon: 'House Baratheon',
    greyjoy: 'House Greyjoy',
    lannister: 'House Lannister',
    martell: 'House Martell',
    stark: 'House Stark',
    targaryen: 'House Targaryen',
    thenightswatch: "The Night's Watch",
    tyrell: 'House Tyrell'
};

// Faction cards aren't in the cards table, so their names come from here
const FactionJoin = `LEFT JOIN (VALUES ${Object.entries(FactionNames)
    .map(([code, name]) => `('${code}', '${name.replace(/'/g, "''")}')`)
    .join(', ')}) f (code, name)`;

export const FactionCodes = Object.keys(FactionNames);

export const MaxCodesPerRequest = 500;
const EmailClaimMinutes = 15;

export class AltArtError extends Error {}

const GrantStatusSql = {
    waiting: "(g.status = 'pending' AND g.user_id IS NOT NULL)",
    unused: "(g.status = 'pending' AND g.user_id IS NULL)",
    redeemed: "g.status = 'redeemed'",
    expired: "g.status = 'expired'",
    revoked: "g.status = 'revoked'"
};

const GrantMethodSql = {
    direct: 'g.code_hash IS NULL',
    code: 'g.code_hash IS NOT NULL'
};

const likePattern = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

const ArtColumns = `a.id::text AS "_id", a.public_id AS "publicId", a.card_code AS "cardCode",
    COALESCE(c.data->>'name', f.name) AS "cardName", COALESCE(c.data->>'type', 'faction') AS "cardType", a.description, a.artist,
    a.occasion_event_id::text AS "occasionEventId", COALESCE(e.name, a.occasion_text) AS "occasion",
    a.occasion_text AS "occasionText", a.status, a.width, a.height, a.image_uploaded_at AS "imageUploadedAt",
    a.created_at AS "createdAt", a.updated_at AS "updatedAt", a.retired_at AS "retiredAt"`;

const ArtFrom = `alt_arts a
    LEFT JOIN cards c ON c.code = a.card_code
    ${FactionJoin} ON f.code = a.card_code
    LEFT JOIN events e ON e.id = a.occasion_event_id`;

const GrantColumns = `g.id::text AS "_id", g.alt_art_id::text AS "altArtId", g.card_code AS "cardCode",
    g.user_id::text AS "userId", u.username, (g.code_hash IS NOT NULL) AS "viaCode",
    g.code_hint AS "codeHint", g.status, g.in_use AS "inUse", s.username AS "sentBy", g.sent_at AS "sentAt",
    g.email_sent_at AS "emailSentAt", g.expires_at AS "expiresAt", g.redeemed_at AS "redeemedAt",
    r.username AS "revokedBy", g.revoked_at AS "revokedAt", g.revoke_reason AS "revokeReason", g.note, g.message,
    a.public_id AS "publicId", a.status AS "artStatus", COALESCE(c.data->>'name', f.name) AS "cardName",
    COALESCE(c.data->>'type', 'faction') AS "cardType", COALESCE(e.name, a.occasion_text) AS "occasion"`;

const GrantFrom = `alt_art_grants g
    JOIN alt_arts a ON a.id = g.alt_art_id
    LEFT JOIN cards c ON c.code = g.card_code
    ${FactionJoin} ON f.code = g.card_code
    LEFT JOIN events e ON e.id = a.occasion_event_id
    LEFT JOIN users u ON u.id = g.user_id
    LEFT JOIN users s ON s.id = g.sent_by
    LEFT JOIN users r ON r.id = g.revoked_by`;

const PlayerArtColumns = `g.id::text AS "_id", g.card_code AS "cardCode", g.status, g.in_use AS "inUse",
    g.expires_at AS "expiresAt", g.redeemed_at AS "redeemedAt", a.public_id AS "publicId", g.message,
    a.description, a.artist, COALESCE(e.name, a.occasion_text) AS "occasion", COALESCE(c.data->>'name', f.name) AS "cardName",
    COALESCE(c.data->>'type', 'faction') AS "cardType", COALESCE(c.data->>'faction', g.card_code) AS "faction"`;

const PlayerArtFrom = `alt_art_grants g
    JOIN alt_arts a ON a.id = g.alt_art_id
    LEFT JOIN cards c ON c.code = g.card_code
    ${FactionJoin} ON f.code = g.card_code
    LEFT JOIN events e ON e.id = a.occasion_event_id`;

const LiveArtStatuses = "('active', 'retired')";

const CanReceiveSql = 'u.verified AND NOT u.disabled';

const EveryoneWithoutSql = `${CanReceiveSql} AND NOT EXISTS (
    SELECT 1 FROM alt_art_grants g WHERE g.alt_art_id = $1 AND g.user_id = u.id
        AND g.status IN ('pending', 'redeemed'))`;

const EmailWaitingSql = `g.status = 'pending' AND (g.expires_at IS NULL OR g.expires_at > now())
    AND g.email_sent_at IS NULL AND u.verified AND u.email IS NOT NULL
    AND (g.email_claimed_at IS NULL OR g.email_claimed_at < now() - interval '${EmailClaimMinutes} minutes')`;

class AltArtService extends EventEmitter {
    constructor(configService, db = defaultDb) {
        super();
        this.configService = configService;
        this.db = db;
    }

    get codeSecret() {
        return this.configService.getValue('hmacSecret');
    }

    artFilter({ id, statuses, search } = {}) {
        const conditions = ['true'];
        const params = [];

        if (id) {
            params.push(id);
            conditions.push(`a.id = $${params.length}`);
        }

        if (statuses?.length) {
            params.push(statuses);
            conditions.push(`a.status = ANY($${params.length}::text[])`);
        }

        if (search) {
            params.push(likePattern(search));
            conditions.push(`(COALESCE(c.data->>'name', f.name) ILIKE $${params.length}
                OR COALESCE(e.name, a.occasion_text) ILIKE $${params.length})`);
        }

        return { where: conditions.join(' AND '), params };
    }

    getArts(filters = {}, { limit = null, offset = 0 } = {}) {
        const { where, params } = this.artFilter(filters);

        return this.db.query(
            `WITH page AS (
                SELECT a.id FROM ${ArtFrom} WHERE ${where}
                ORDER BY a.created_at DESC, a.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}
            )
            SELECT ${ArtColumns},
                count(g.id)::int AS "sent",
                count(g.id) FILTER (WHERE g.status = 'redeemed')::int AS "redeemed",
                count(g.id) FILTER (WHERE g.status = 'pending' AND g.user_id IS NOT NULL)::int AS "waiting",
                count(g.id) FILTER (WHERE g.status = 'pending' AND g.user_id IS NULL)::int AS "unusedCodes",
                count(g.id) FILTER (WHERE g.status = 'revoked')::int AS "revoked"
            FROM ${ArtFrom} JOIN page ON page.id = a.id
                LEFT JOIN alt_art_grants g ON g.alt_art_id = a.id
            GROUP BY a.id, c.code, e.id, f.name
            ORDER BY a.created_at DESC, a.id DESC`,
            [...params, limit, offset]
        );
    }

    async countArts(filters = {}) {
        const { where, params } = this.artFilter(filters);
        const rows = await this.db.query(
            `SELECT count(*)::int AS total FROM ${ArtFrom} WHERE ${where}`,
            params
        );

        return rows[0].total;
    }

    getArtOptions(filters = {}) {
        const { where, params } = this.artFilter(filters);

        return this.db.query(
            `SELECT a.id::text AS "_id", a.card_code AS "cardCode", a.status,
                COALESCE(c.data->>'name', f.name) AS "cardName",
                COALESCE(e.name, a.occasion_text) AS "occasion"
            FROM ${ArtFrom} WHERE ${where} ORDER BY a.card_code, a.id`,
            params
        );
    }

    async getArt(id) {
        const rows = await this.db.query(`SELECT ${ArtColumns} FROM ${ArtFrom} WHERE a.id = $1`, [
            id
        ]);

        return rows[0];
    }

    async getCardType(cardCode, db = this.db) {
        if (FactionCodes.includes(cardCode)) {
            return 'faction';
        }

        const rows = await db.query("SELECT data->>'type' AS type FROM cards WHERE code = $1", [
            cardCode
        ]);

        return rows[0]?.type;
    }

    async createArt(art, actorId) {
        const id = await this.db.transaction(async (tx) => {
            await this.checkCardCode(art.cardCode, tx);
            const occasionText = await this.resolveOccasion(art, tx);
            const rows = await tx.query(
                `INSERT INTO alt_arts (public_id, card_code, description, artist, occasion_event_id, occasion_text,
                    width, height, image_uploaded_at, created_by, updated_by)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), $9, $9) RETURNING id`,
                [
                    art.publicId,
                    art.cardCode,
                    art.description || null,
                    art.artist || null,
                    art.occasionEventId || null,
                    occasionText,
                    art.width,
                    art.height,
                    actorId
                ]
            );

            return String(rows[0].id);
        });

        return this.getArt(id);
    }

    async updateArt(id, art, actorId) {
        await this.db.transaction(async (tx) => {
            const existing = (
                await tx.query('SELECT card_code, status FROM alt_arts WHERE id = $1 FOR UPDATE', [
                    id
                ])
            )[0];
            if (!existing) {
                throw new AltArtError('That art does not exist');
            }

            if (existing.status !== 'draft') {
                throw new AltArtError('Only draft arts can be edited');
            }

            if (art.cardCode !== existing.card_code) {
                await this.checkCardCode(art.cardCode, tx);
            }

            const occasionText = await this.resolveOccasion(art, tx);
            await tx.query(
                `UPDATE alt_arts SET card_code = $2, description = $3, artist = $4, occasion_event_id = $5,
                    occasion_text = $6, public_id = COALESCE($7, public_id), width = COALESCE($8, width),
                    height = COALESCE($9, height),
                    image_uploaded_at = CASE WHEN $7::text IS NULL THEN image_uploaded_at ELSE now() END,
                    updated_by = $10, updated_at = now()
                WHERE id = $1`,
                [
                    id,
                    art.cardCode,
                    art.description || null,
                    art.artist || null,
                    art.occasionEventId || null,
                    occasionText,
                    art.publicId ?? null,
                    art.width ?? null,
                    art.height ?? null,
                    actorId
                ]
            );
        });

        return this.getArt(id);
    }

    // Drafts are never sent, so no one owns one and no game shows it
    async deleteArt(id) {
        const rows = await this.db.query(
            `DELETE FROM alt_arts WHERE id = $1 AND status = 'draft' RETURNING public_id AS "publicId"`,
            [id]
        );
        if (rows.length === 0) {
            throw new AltArtError('Only draft arts can be deleted');
        }

        return rows[0].publicId;
    }

    async setArtStatus(id, status, actorId) {
        const allowedFrom = { active: ['draft'], retired: ['active'] }[status];
        if (!allowedFrom) {
            throw new AltArtError('That is not a status an art can be given');
        }

        const rows = await this.db.query(
            `UPDATE alt_arts SET status = $2, retired_at = CASE WHEN $2 = 'retired' THEN now() END,
                updated_by = $3, updated_at = now()
            WHERE id = $1 AND status = ANY($4::text[]) RETURNING id`,
            [id, status, actorId, allowedFrom]
        );
        if (rows.length === 0) {
            throw new AltArtError(`Only ${allowedFrom.join(' or ')} arts can be made ${status}`);
        }

        return this.getArt(id);
    }

    async checkCardCode(cardCode, db = this.db) {
        const type = await this.getCardType(cardCode, db);
        if (!type) {
            throw new AltArtError('That card does not exist');
        }

        if (type === 'title') {
            throw new AltArtError("Title cards can't have alt art");
        }

        return type;
    }

    async resolveOccasion(art, db = this.db) {
        if (art.occasionEventId) {
            const rows = await db.query('SELECT name FROM events WHERE id = $1', [
                art.occasionEventId
            ]);
            if (rows.length === 0) {
                throw new AltArtError('That event does not exist');
            }

            return rows[0].name;
        }

        return art.occasionText || null;
    }

    async findRecipients(artId, usernames, db = this.db) {
        const names = [
            ...new Set(usernames.map((name) => name.trim()).filter((name) => name.length > 0))
        ];
        if (names.length > MaxRecipientsPerSend) {
            throw new AltArtError(
                `An art can be sent to at most ${MaxRecipientsPerSend.toLocaleString('en')} accounts at once`
            );
        }

        const users = await db.query(
            `SELECT u.id::text AS "userId", u.username, u.email, u.verified, u.disabled,
                EXISTS (SELECT 1 FROM alt_art_grants g WHERE g.alt_art_id = $1 AND g.user_id = u.id
                    AND g.status IN ('pending', 'redeemed')) AS "hasArt"
            FROM users u WHERE lower(u.username) = ANY($2::text[])`,
            [artId, names.map((name) => name.toLowerCase())]
        );
        const byName = new Map(users.map((user) => [user.username.toLowerCase(), user]));

        const open = users.filter((user) => !user.hasArt);

        // A code can still be locked to an account that can't be sent arts
        return {
            found: open.filter((user) => user.verified && !user.disabled),
            unverified: open.filter((user) => !user.verified && !user.disabled),
            disabled: open.filter((user) => user.disabled),
            notFound: names.filter((name) => !byName.has(name.toLowerCase())),
            alreadyHave: users.filter((user) => user.hasArt).map((user) => user.username)
        };
    }

    async sendArt(artId, usernames, { expiresAt, note, message } = {}, actorId) {
        if (!usernames.some((name) => name.trim())) {
            throw new AltArtError('Add at least one account');
        }

        const { found, grants } = await this.db.transaction(async (tx) => {
            const art = await this.lockSendableArt(artId, tx);
            const { found } = await this.findRecipients(artId, usernames, tx);
            if (found.length === 0) {
                throw new AltArtError(
                    'Every account listed already has this art, is not verified, or does not exist'
                );
            }

            const grants = await tx.query(
                `INSERT INTO alt_art_grants (alt_art_id, card_code, user_id, sent_by, expires_at, note,
                    message, updated_by)
                SELECT $1, $2, u.user_id, $3, $4, $5, $6, $3
                FROM unnest($7::bigint[]) AS u (user_id)
                ON CONFLICT (alt_art_id, user_id) WHERE user_id IS NOT NULL AND status IN ('pending', 'redeemed')
                DO NOTHING RETURNING id::text AS "grantId", user_id::text AS "userId"`,
                [
                    artId,
                    art.card_code,
                    actorId,
                    expiresAt || null,
                    note || null,
                    message || null,
                    found.map((user) => user.userId)
                ]
            );

            return { found, grants };
        });

        if (grants.length > 0) {
            const names = new Map(found.map((user) => [user.userId, user.username]));
            this.emit(
                'altArtsSent',
                grants.map((grant) => names.get(grant.userId))
            );
            this.emit(
                'altArtGrantsCreated',
                grants.map((grant) => grant.grantId)
            );
            this.emit('altArtGrantsChanged');
        }

        return { sent: grants.length };
    }

    async countEveryoneWithout(artId) {
        const rows = await this.db.query(
            `SELECT count(*)::int AS total, (array_agg(u.username ORDER BY lower(u.username)))[1:10] AS sample
            FROM users u WHERE ${EveryoneWithoutSql}`,
            [artId]
        );

        return { total: rows[0].total, sample: rows[0].sample ?? [] };
    }

    // Players online aren't told, and nothing is emailed: the script emails afterwards
    async grantToEveryone(artId, { expiresAt, note, message } = {}, actorId) {
        return this.db.transaction(async (tx) => {
            const art = await this.lockSendableArt(artId, tx);
            const rows = await tx.query(
                `INSERT INTO alt_art_grants (alt_art_id, card_code, user_id, sent_by, expires_at, note,
                    message, updated_by)
                SELECT $1, $2, u.id, $3, $4, $5, $6, $3 FROM users u WHERE ${EveryoneWithoutSql}
                ON CONFLICT (alt_art_id, user_id) WHERE user_id IS NOT NULL AND status IN ('pending', 'redeemed')
                DO NOTHING RETURNING id`,
                [artId, art.card_code, actorId, expiresAt || null, note || null, message || null]
            );

            return rows.length;
        });
    }

    async getWaitingEmailGrantIds(artId) {
        const rows = await this.db.query(
            `SELECT g.id::text AS id FROM alt_art_grants g JOIN users u ON u.id = g.user_id
            WHERE ${EmailWaitingSql} AND ($1::bigint IS NULL OR g.alt_art_id = $1)
            ORDER BY g.id`,
            [artId ?? null]
        );

        return rows.map((row) => row.id);
    }

    // A claim stops two lobbies, or a lobby and the script, emailing the same grant. One that is
    // never marked sent or failed, as when a lobby stops mid-email, can be claimed again later.
    async claimGrantEmail(grantId) {
        const rows = await this.db.query(
            `WITH claimed AS (
                UPDATE alt_art_grants g SET email_claimed_at = now()
                FROM users u
                WHERE g.id = $1 AND u.id = g.user_id AND ${EmailWaitingSql}
                RETURNING g.id
            )
            SELECT g.id::text AS "grantId", u.username, u.email, g.expires_at AS "expiresAt", g.message,
                a.public_id AS "publicId", a.card_code AS "cardCode", a.description,
                COALESCE(c.data->>'name', f.name) AS "cardName",
                COALESCE(c.data->>'type', 'faction') AS "cardType", COALESCE(e.name, a.occasion_text) AS "occasion"
            FROM claimed
                JOIN alt_art_grants g ON g.id = claimed.id
                JOIN users u ON u.id = g.user_id
                JOIN alt_arts a ON a.id = g.alt_art_id
                LEFT JOIN cards c ON c.code = a.card_code
                ${FactionJoin} ON f.code = a.card_code
                LEFT JOIN events e ON e.id = a.occasion_event_id`,
            [grantId]
        );

        return rows[0];
    }

    markEmailFailed(grantId) {
        return this.db.query(
            'UPDATE alt_art_grants SET email_failed_at = now(), email_claimed_at = NULL WHERE id = $1',
            [grantId]
        );
    }

    async generateCodes(artId, count, { expiresAt, note, message, lockedUsername } = {}, actorId) {
        if (!Number.isInteger(count) || count < 1 || count > MaxCodesPerRequest) {
            throw new AltArtError(
                `Codes are generated between 1 and ${MaxCodesPerRequest} at a time`
            );
        }

        if (lockedUsername && count !== 1) {
            throw new AltArtError('A code locked to an account is generated one at a time');
        }

        const codes = await this.db.transaction(async (tx) => {
            const art = await this.lockSendableArt(artId, tx);
            let lockedUserId = null;

            if (lockedUsername) {
                const recipients = await this.findRecipients(artId, [lockedUsername], tx);
                if (recipients.notFound.length > 0) {
                    throw new AltArtError(`There is no account called ${lockedUsername}`);
                }

                if (recipients.alreadyHave.length > 0) {
                    throw new AltArtError(`${lockedUsername} already has this art`);
                }

                lockedUserId = [...recipients.found, ...recipients.unverified][0].userId;
            }

            const codes = Array.from({ length: count }, () => generateCode());
            await tx.query(
                `INSERT INTO alt_art_grants (alt_art_id, card_code, user_id, code_hash, code_hint, sent_by,
                    expires_at, note, message, updated_by)
                SELECT $1, $2, $3, c.code_hash, c.code_hint, $4, $5, $6, $7, $4
                FROM unnest($8::text[], $9::text[]) AS c (code_hash, code_hint)`,
                [
                    artId,
                    art.card_code,
                    lockedUserId,
                    actorId,
                    expiresAt || null,
                    note || null,
                    message || null,
                    codes.map((code) => hashCode(this.codeSecret, code)),
                    codes.map((code) => codeHint(code))
                ]
            );

            return codes.map((code) => formatCode(code));
        });

        this.emit('altArtGrantsChanged');

        return codes;
    }

    async lockSendableArt(artId, tx) {
        const art = (
            await tx.query('SELECT card_code, status FROM alt_arts WHERE id = $1 FOR SHARE', [
                artId
            ])
        )[0];
        if (!art) {
            throw new AltArtError('That art does not exist');
        }

        if (art.status !== 'active') {
            throw new AltArtError('Only active arts can be sent');
        }

        return art;
    }

    markEmailSent(grantId) {
        return this.db.query(
            'UPDATE alt_art_grants SET email_sent_at = now(), email_failed_at = NULL WHERE id = $1',
            [grantId]
        );
    }

    grantFilter(artId, { status, statuses, method, methods, username } = {}) {
        const conditions = ['true'];
        const params = [];
        if (artId) {
            params.push(artId);
            conditions.push(`g.alt_art_id = $${params.length}`);
        }

        const any = (sql, keys) => {
            const parts = keys.map((key) => sql[key]).filter(Boolean);
            if (parts.length > 0) {
                conditions.push(`(${parts.join(' OR ')})`);
            }
        };

        any(GrantStatusSql, statuses ?? (status ? [status] : []));
        any(GrantMethodSql, methods ?? (method ? [method] : []));

        if (username) {
            params.push(likePattern(username));
            conditions.push(`u.username ILIKE $${params.length}`);
        }

        return { where: conditions.join(' AND '), params };
    }

    getGrants(artId, filters = {}, { limit = 1000, offset = 0 } = {}) {
        const { where, params } = this.grantFilter(artId, filters);

        return this.db.query(
            `SELECT ${GrantColumns} FROM ${GrantFrom} WHERE ${where}
            ORDER BY g.sent_at DESC, g.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
    }

    async countGrants(artId, filters = {}) {
        const { where, params } = this.grantFilter(artId, filters);
        const rows = await this.db.query(
            `SELECT count(*)::int AS total FROM alt_art_grants g LEFT JOIN users u ON u.id = g.user_id
            WHERE ${where}`,
            params
        );

        return rows[0].total;
    }

    async getGrantTotals(artId) {
        const rows = await this.db.query(
            `SELECT count(*)::int AS "sent",
                count(*) FILTER (WHERE status = 'redeemed')::int AS "redeemed",
                count(*) FILTER (WHERE status = 'pending' AND user_id IS NOT NULL)::int AS "waiting",
                count(*) FILTER (WHERE status = 'pending' AND user_id IS NULL)::int AS "unusedCodes",
                count(*) FILTER (WHERE status = 'revoked')::int AS "revoked"
            FROM alt_art_grants WHERE $1::bigint IS NULL OR alt_art_id = $1`,
            [artId ?? null]
        );

        return rows[0];
    }

    async revokeGrant(grantId, reason, actorId) {
        if (typeof reason !== 'string' || reason.trim().length === 0) {
            throw new AltArtError('A reason is needed to revoke an art');
        }

        const rows = await this.db.query(
            `UPDATE alt_art_grants SET status = 'revoked', in_use = false, revoked_by = $2, revoked_at = now(),
                revoke_reason = $3, updated_by = $2, updated_at = now()
            WHERE id = $1 AND status IN ('pending', 'redeemed') RETURNING id`,
            [grantId, actorId, reason.trim()]
        );
        if (rows.length === 0) {
            throw new AltArtError('Only waiting or redeemed arts can be revoked');
        }

        const grant = (
            await this.db.query(`SELECT ${GrantColumns} FROM ${GrantFrom} WHERE g.id = $1`, [
                grantId
            ])
        )[0];

        if (grant.username) {
            this.emit('altArtsChanged', [grant.username]);
        }

        this.emit('altArtGrantsChanged');

        return grant;
    }

    // An unused code was never given to anyone, so it can simply go
    async deleteUnusedCode(grantId) {
        const rows = await this.db.query(
            `DELETE FROM alt_art_grants
            WHERE id = $1 AND code_hash IS NOT NULL AND user_id IS NULL AND status IN ('pending', 'expired')
            RETURNING id`,
            [grantId]
        );
        if (rows.length === 0) {
            throw new AltArtError('Only unused codes can be deleted');
        }

        this.emit('altArtGrantsChanged');
    }

    async expirePendingGrants(now = new Date()) {
        const rows = await this.db.query(
            `UPDATE alt_art_grants SET status = 'expired', updated_at = now()
            WHERE status = 'pending' AND expires_at <= $1 RETURNING id`,
            [now]
        );
        if (rows.length > 0) {
            this.emit('altArtGrantsChanged');
        }

        return rows.length;
    }

    async getCollection(userId) {
        const rows = await this.db.query(
            `SELECT ${PlayerArtColumns} FROM ${PlayerArtFrom}
            WHERE g.user_id = $1 AND a.status IN ${LiveArtStatuses}
                AND (g.status = 'redeemed'
                    OR (g.status = 'pending' AND g.code_hash IS NULL AND (g.expires_at IS NULL OR g.expires_at > now())))
            ORDER BY g.card_code, g.redeemed_at, g.id`,
            [userId]
        );

        return {
            owned: rows.filter((row) => row.status === 'redeemed'),
            pending: rows.filter((row) => row.status === 'pending')
        };
    }

    async countPending(userId) {
        const rows = await this.db.query(
            `SELECT count(*)::int AS count FROM alt_art_grants g JOIN alt_arts a ON a.id = g.alt_art_id
            WHERE g.user_id = $1 AND g.status = 'pending' AND g.code_hash IS NULL
                AND (g.expires_at IS NULL OR g.expires_at > now()) AND a.status IN ${LiveArtStatuses}`,
            [userId]
        );

        return rows[0].count;
    }

    redeemGrant(userId, grantId) {
        return this.redeem(userId, 'g.id = $1 AND g.code_hash IS NULL', [grantId]);
    }

    redeemCode(userId, input) {
        const code = normaliseCode(input);
        if (!code) {
            return Promise.resolve({ success: false, reason: 'malformed' });
        }

        return this.redeem(userId, 'g.code_hash = $1', [hashCode(this.codeSecret, code)]);
    }

    async redeem(userId, where, params) {
        const result = await this.db.transaction(async (tx) => {
            const grant = (
                await tx.query(
                    `SELECT g.id, g.alt_art_id, g.card_code, g.user_id::text AS user_id, g.status, g.expires_at,
                        a.status AS art_status
                    FROM alt_art_grants g JOIN alt_arts a ON a.id = g.alt_art_id
                    WHERE ${where} FOR UPDATE OF g`,
                    params
                )
            )[0];

            const failure = this.checkRedeemable(grant, userId);
            if (failure === 'expired') {
                await tx.query(
                    "UPDATE alt_art_grants SET status = 'expired', updated_at = now() WHERE id = $1",
                    [grant.id]
                );
            }

            if (failure) {
                return { success: false, reason: failure };
            }

            const owned = (
                await tx.query(
                    `SELECT id, status FROM alt_art_grants
                    WHERE alt_art_id = $1 AND user_id = $2 AND id <> $3 AND status IN ('pending', 'redeemed')
                    FOR UPDATE`,
                    [grant.alt_art_id, userId, grant.id]
                )
            )[0];
            if (owned?.status === 'redeemed') {
                return { success: false, reason: 'already_owned' };
            }

            // A code for an art the player was also sent directly redeems the direct grant, and
            // leaves the code unused
            const redeemId = owned ? owned.id : grant.id;
            const inUse = await tx.query(
                'SELECT 1 FROM alt_art_grants WHERE user_id = $1 AND card_code = $2 AND in_use',
                [userId, grant.card_code]
            );
            await tx.query(
                `UPDATE alt_art_grants SET user_id = $2, status = 'redeemed', redeemed_at = now(), in_use = $3,
                    updated_at = now()
                WHERE id = $1`,
                [redeemId, userId, inUse.length === 0]
            );

            return {
                success: true,
                grant: (
                    await tx.query(
                        `SELECT ${PlayerArtColumns} FROM ${PlayerArtFrom} WHERE g.id = $1`,
                        [redeemId]
                    )
                )[0]
            };
        });

        if (result.success) {
            this.emit('altArtGrantsChanged');
        }

        return result;
    }

    checkRedeemable(grant, userId) {
        if (!grant || (grant.user_id && grant.user_id !== String(userId))) {
            return grant?.user_id ? 'locked' : 'not_found';
        }

        if (grant.status !== 'pending') {
            return grant.status === 'redeemed' ? 'used' : grant.status;
        }

        if (grant.expires_at && grant.expires_at <= new Date()) {
            return 'expired';
        }

        if (!['active', 'retired'].includes(grant.art_status)) {
            return 'art_unavailable';
        }

        return undefined;
    }

    async setInUse(userId, cardCode, grantId) {
        return this.db.transaction(async (tx) => {
            if (grantId) {
                const grant = (
                    await tx.query(
                        `SELECT g.id FROM alt_art_grants g JOIN alt_arts a ON a.id = g.alt_art_id
                        WHERE g.id = $1 AND g.user_id = $2 AND g.card_code = $3 AND g.status = 'redeemed'
                            AND a.status IN ${LiveArtStatuses}
                        FOR UPDATE OF g`,
                        [grantId, userId, cardCode]
                    )
                )[0];
                if (!grant) {
                    throw new AltArtError('You do not own that art');
                }
            }

            await tx.query(
                `UPDATE alt_art_grants SET in_use = false, updated_at = now()
                WHERE user_id = $1 AND card_code = $2 AND in_use`,
                [userId, cardCode]
            );

            if (grantId) {
                await tx.query(
                    'UPDATE alt_art_grants SET in_use = true, updated_at = now() WHERE id = $1',
                    [grantId]
                );
            }
        });
    }

    async getArtsInUse(userId, cardCodes) {
        const rows = await this.db.query(
            `SELECT g.card_code, a.public_id FROM alt_art_grants g JOIN alt_arts a ON a.id = g.alt_art_id
            WHERE g.user_id = $1 AND g.in_use AND g.status = 'redeemed' AND a.status IN ${LiveArtStatuses}
                AND g.card_code = ANY($2::text[])`,
            [userId, cardCodes]
        );

        return Object.fromEntries(rows.map((row) => [row.card_code, row.public_id]));
    }
}

export default AltArtService;
