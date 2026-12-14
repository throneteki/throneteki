import EventEmitter from 'events';
import defaultDb from '../db/index.js';
import { codeHint, formatCode, generateCode, hashCode, normaliseCode } from '../altArtCodes.js';
import logger from '../log.js';
import { sleep } from '../util.js';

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
const MaxRecipientsPerSend = 20000;
const SendBatchSize = 250;
// A pause between batches, so a large send shares the database with everything else
const SendBatchPauseMs = 250;
// Emails a restart left unsent are sent if their grant is this recent
const EmailResumeDays = 7;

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

// Arts are only sent to these accounts, whether named or sent to everyone
const CanReceiveSql = 'u.verified AND NOT u.disabled';

class AltArtService extends EventEmitter {
    constructor(configService, db = defaultDb) {
        super();
        this.configService = configService;
        this.db = db;
        this.runningSends = new Set();
    }

    get codeSecret() {
        return this.configService.getValue('hmacSecret');
    }

    // Arts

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

    // Counts are only worked out for the arts on the page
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

    // The card's type, when it can have alt art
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

    // Sending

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

    getEligibleRecipients(artId) {
        return this.db.query(
            `SELECT u.id::text AS "userId", u.username, u.verified FROM users u
            WHERE ${CanReceiveSql} AND NOT EXISTS (
                SELECT 1 FROM alt_art_grants g WHERE g.alt_art_id = $1 AND g.user_id = u.id
                    AND g.status IN ('pending', 'redeemed'))
            ORDER BY lower(u.username)`,
            [artId]
        );
    }

    // Names that can't be sent the art are left out here, so a send only counts the accounts it
    // gives the art to
    async createSend(artId, usernames, { expiresAt, note, message } = {}, actorId) {
        if (!usernames.some((name) => name.trim())) {
            throw new AltArtError('Add at least one account');
        }

        const id = await this.db.transaction(async (tx) => {
            await this.lockSendableArt(artId, tx);
            const { found } = await this.findRecipients(artId, usernames, tx);
            if (found.length === 0) {
                throw new AltArtError(
                    'Every account listed already has this art, is not verified, or does not exist'
                );
            }

            const rows = await tx.query(
                `INSERT INTO alt_art_sends (alt_art_id, usernames, expires_at, note, message, created_by)
                VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
                [
                    artId,
                    found.map((user) => user.username),
                    expiresAt || null,
                    note || null,
                    message || null,
                    actorId
                ]
            );

            return rows[0].id;
        });

        return this.getSend(id);
    }

    startSend(sendId) {
        this.runSend(sendId).catch((err) =>
            logger.error('Alt art send %s stopped %s', sendId, err)
        );
    }

    // Each batch locks the send, so two lobbies can't work on the same one, and adding a grant
    // twice is skipped, so a batch can safely run again
    async runSend(sendId) {
        if (this.runningSends.has(sendId)) {
            return;
        }

        this.runningSends.add(sendId);
        try {
            for (;;) {
                const batch = await this.processSendBatch(sendId);
                if (!batch) {
                    break;
                }

                if (batch.grants.length > 0) {
                    this.emit(
                        'altArtsSent',
                        batch.grants.map((grant) => grant.username)
                    );
                    this.emit(
                        'altArtGrantsCreated',
                        batch.grants.map((grant) => grant.grantId)
                    );
                    this.emit('altArtGrantsChanged');
                }

                this.emit('altArtSendProgress', sendId);
                if (batch.isDone) {
                    break;
                }

                await sleep(SendBatchPauseMs);
            }
        } catch (err) {
            await this.db.query(
                `UPDATE alt_art_sends SET status = 'failed', error = $2, updated_at = now()
                WHERE id = $1 AND status = 'running'`,
                [sendId, err instanceof AltArtError ? err.message : null]
            );
            this.emit('altArtSendProgress', sendId);
            throw err;
        } finally {
            this.runningSends.delete(sendId);
        }
    }

    processSendBatch(sendId) {
        return this.db.transaction(async (tx) => {
            const send = (
                await tx.query(
                    `SELECT s.alt_art_id, s.usernames[s.processed + 1 : s.processed + $2] AS batch,
                        s.processed, cardinality(s.usernames) AS total, s.expires_at, s.note, s.message,
                        s.created_by
                    FROM alt_art_sends s WHERE s.id = $1 AND s.status = 'running'
                    FOR UPDATE SKIP LOCKED`,
                    [sendId, SendBatchSize]
                )
            )[0];
            if (!send) {
                return undefined;
            }

            const art = await this.lockSendableArt(send.alt_art_id, tx);
            const found = await tx.query(
                `SELECT u.id AS user_id, u.username FROM users u
                WHERE lower(u.username) = ANY($1::text[]) AND ${CanReceiveSql}`,
                [send.batch.map((name) => name.toLowerCase())]
            );
            const grants = await tx.query(
                `INSERT INTO alt_art_grants (alt_art_id, card_code, user_id, sent_by, expires_at, note,
                    message, send_id, updated_by)
                SELECT $1, $2, u.user_id, $3, $4, $5, $6, $7, $3
                FROM unnest($8::bigint[]) AS u (user_id)
                ON CONFLICT (alt_art_id, user_id) WHERE user_id IS NOT NULL AND status IN ('pending', 'redeemed')
                DO NOTHING RETURNING id::text AS "grantId", user_id`,
                [
                    send.alt_art_id,
                    art.card_code,
                    send.created_by,
                    send.expires_at,
                    send.note,
                    send.message,
                    sendId,
                    found.map((user) => user.user_id)
                ]
            );

            const processed = send.processed + send.batch.length;
            const isDone = processed >= send.total;
            await tx.query(
                `UPDATE alt_art_sends SET processed = $2, sent = sent + $3,
                    status = CASE WHEN $4 THEN 'done' ELSE status END,
                    finished_at = CASE WHEN $4 THEN now() END, updated_at = now()
                WHERE id = $1`,
                [sendId, processed, grants.length, isDone]
            );

            const names = new Map(found.map((user) => [String(user.user_id), user.username]));

            return {
                isDone,
                grants: grants.map((grant) => ({
                    grantId: grant.grantId,
                    username: names.get(String(grant.user_id))
                }))
            };
        });
    }

    async retrySend(sendId) {
        const rows = await this.db.query(
            `UPDATE alt_art_sends SET status = 'running', error = NULL, updated_at = now()
            WHERE id = $1 AND status = 'failed' RETURNING id`,
            [sendId]
        );
        if (rows.length === 0) {
            throw new AltArtError('Only a failed send can be retried');
        }

        return this.getSend(sendId);
    }

    getRunningSendIds() {
        return this.db
            .query("SELECT id::text AS id FROM alt_art_sends WHERE status = 'running' ORDER BY id")
            .then((rows) => rows.map((row) => row.id));
    }

    async getSend(sendId) {
        return (await this.getSends({ id: sendId }))[0];
    }

    // A grant redeemed before its email went counts in no email total. Sends are picked first, so
    // emails are counted only for those shown.
    getSends({ id, active = false, keep = [], limit = 50, offset = 0 } = {}) {
        const [picked, where, params] = id
            ? ['SELECT id FROM alt_art_sends WHERE id = $1', 'true', [id]]
            : active
              ? [
                    `SELECT id FROM alt_art_sends WHERE status <> 'done' OR id = ANY($1::bigint[])
                        OR finished_at > now() - interval '${EmailResumeDays} days'`,
                    "(s.status <> 'done' OR em.waiting > 0 OR s.id = ANY($1::bigint[]))",
                    [keep]
                ]
              : [
                    'SELECT id FROM alt_art_sends ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2',
                    'true',
                    [limit, offset]
                ];

        return this.db.query(
            `WITH picked AS (${picked})
            SELECT s.id::text AS "_id", s.alt_art_id::text AS "altArtId", s.status, s.error,
                cardinality(s.usernames) AS total, s.processed, s.sent, s.expires_at AS "expiresAt",
                s.message, s.note,
                cu.username AS "sentBy", s.created_at AS "createdAt", s.finished_at AS "finishedAt",
                COALESCE(c.data->>'name', f.name) AS "cardName", COALESCE(e.name, a.occasion_text) AS "occasion",
                a.public_id AS "publicId", a.card_code AS "cardCode",
                COALESCE(c.data->>'type', 'faction') AS "cardType",
                em.sent AS "emailsSent", em.failed AS "emailsFailed",
                (em.sent + em.failed + em.waiting) AS "emailsTotal"
            FROM picked
                JOIN alt_art_sends s ON s.id = picked.id
                JOIN alt_arts a ON a.id = s.alt_art_id
                LEFT JOIN cards c ON c.code = a.card_code
                ${FactionJoin} ON f.code = a.card_code
                LEFT JOIN events e ON e.id = a.occasion_event_id
                LEFT JOIN users cu ON cu.id = s.created_by
                CROSS JOIN LATERAL (
                    SELECT count(*) FILTER (WHERE g.email_sent_at IS NOT NULL)::int AS sent,
                        count(*) FILTER (WHERE g.email_sent_at IS NULL AND g.email_failed_at IS NOT NULL
                            AND g.status = 'pending')::int AS failed,
                        count(*) FILTER (WHERE g.email_sent_at IS NULL AND g.email_failed_at IS NULL
                            AND g.status = 'pending' AND u.verified AND u.email IS NOT NULL)::int AS waiting
                    FROM alt_art_grants g JOIN users u ON u.id = g.user_id WHERE g.send_id = s.id
                ) em
            WHERE ${where}
            ORDER BY s.created_at DESC, s.id DESC`,
            params
        );
    }

    async countSends() {
        const rows = await this.db.query('SELECT count(*)::int AS total FROM alt_art_sends');

        return rows[0].total;
    }

    // Only waiting grants to verified accounts are emailed
    getGrantEmails(grantIds) {
        return this.db.query(
            `SELECT g.id::text AS "grantId", g.send_id::text AS "sendId", u.username, u.email,
                g.expires_at AS "expiresAt", g.message, a.public_id AS "publicId", a.card_code AS "cardCode",
                a.description, COALESCE(c.data->>'name', f.name) AS "cardName",
                COALESCE(c.data->>'type', 'faction') AS "cardType", COALESCE(e.name, a.occasion_text) AS "occasion"
            FROM alt_art_grants g
                JOIN users u ON u.id = g.user_id
                JOIN alt_arts a ON a.id = g.alt_art_id
                LEFT JOIN cards c ON c.code = a.card_code
                ${FactionJoin} ON f.code = a.card_code
                LEFT JOIN events e ON e.id = a.occasion_event_id
            WHERE g.id = ANY($1::bigint[]) AND g.status = 'pending' AND u.verified AND u.email IS NOT NULL
                AND g.email_sent_at IS NULL
            ORDER BY g.id`,
            [grantIds]
        );
    }

    async getUnsentEmailGrantIds() {
        const rows = await this.db.query(
            `SELECT g.id::text AS id FROM alt_art_grants g JOIN users u ON u.id = g.user_id
            WHERE g.send_id IS NOT NULL AND g.status = 'pending' AND u.verified AND u.email IS NOT NULL
                AND g.email_sent_at IS NULL AND g.email_failed_at IS NULL
                AND g.sent_at > now() - interval '${EmailResumeDays} days'
            ORDER BY g.id`
        );

        return rows.map((row) => row.id);
    }

    async retrySendEmails(sendId) {
        const rows = await this.db.query(
            `UPDATE alt_art_grants SET email_failed_at = NULL
            WHERE send_id = $1 AND email_failed_at IS NOT NULL AND status = 'pending'
            RETURNING id::text AS id`,
            [sendId]
        );

        return rows.map((row) => row.id);
    }

    markEmailFailed(grantId) {
        return this.db.query('UPDATE alt_art_grants SET email_failed_at = now() WHERE id = $1', [
            grantId
        ]);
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

            const codes = [];
            for (let i = 0; i < count; i++) {
                const code = generateCode();
                await tx.query(
                    `INSERT INTO alt_art_grants (alt_art_id, card_code, user_id, code_hash, code_hint, sent_by,
                        expires_at, note, message, updated_by)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $6)`,
                    [
                        artId,
                        art.card_code,
                        lockedUserId,
                        hashCode(this.codeSecret, code),
                        codeHint(code),
                        actorId,
                        expiresAt || null,
                        note || null,
                        message || null
                    ]
                );
                codes.push(formatCode(code));
            }

            return codes;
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

    // Tracking

    // A null artId lists the grants of every art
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

    // Players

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
