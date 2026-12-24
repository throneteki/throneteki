import EventEmitter from 'events';
import defaultDb from '../db/index.js';

export const DailyReportLimit = 10;
const DayMs = 24 * 60 * 60 * 1000;
const DismissedRetentionDays = 183;
const ActionedRetentionDays = 365;
const UniqueViolation = '23505';
// Any number, as long as nothing else takes advisory locks under it
const ReportLimitLock = 5361;

const ReportColumns = `r.id::text AS "id", r.source, r.reference, r.game_id AS "gameId", r.reason,
    r.details, r.snapshot, r.status, r.created_at AS "createdAt", r.handled_at AS "handledAt",
    r.moderator_note AS "moderatorNote", reporter.username AS "reporter",
    reported.username AS "reportedUser", reported.chat_banned AS "reportedUserChatBanned",
    reported.disabled AS "reportedUserDisabled", handler.username AS "handledBy"`;

const ReportJoins = `JOIN users reporter ON reporter.id = r.reporter_id
    JOIN users reported ON reported.id = r.reported_user_id
    LEFT JOIN users handler ON handler.id = r.handled_by`;

const toUserId = (id) => (/^\d{1,18}$/.test(String(id ?? '')) ? Number(id) : undefined);

class ReportService extends EventEmitter {
    constructor(db = defaultDb) {
        super();

        this.db = db;
    }

    /**
     * @returns {Promise<{ id?: string, error?: 'self' | 'unknownuser' | 'limit' | 'duplicate' }>}
     */
    async createReport({
        reporter,
        reporterId: givenReporterId,
        reportedUsername,
        reportedUserId: givenReportedUserId,
        source,
        reference,
        gameId,
        reason,
        details,
        snapshot,
        now = new Date()
    }) {
        const reporterId = await this.findUserId(givenReporterId, reporter);
        const reportedId = await this.findUserId(givenReportedUserId, reportedUsername);
        if (!reporterId || !reportedId) {
            return { error: 'unknownuser' };
        }

        if (reporterId === reportedId) {
            return { error: 'self' };
        }

        const result = await this.db.transaction(async (tx) => {
            await tx.query('SELECT pg_advisory_xact_lock($1, $2)', [ReportLimitLock, reporterId]);

            const [recent] = await tx.query(
                'SELECT count(*)::int AS count FROM reports WHERE reporter_id = $1 AND created_at > $2',
                [reporterId, new Date(now.getTime() - DayMs)]
            );
            if (recent.count >= DailyReportLimit) {
                return { error: 'limit' };
            }

            const rows = await tx.query(
                `INSERT INTO reports (reporter_id, reported_user_id, source, reference, game_id, reason,
                    details, snapshot, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                ON CONFLICT (reporter_id, source, reference) WHERE status = 'open' DO NOTHING
                RETURNING id::text AS id`,
                [
                    reporterId,
                    reportedId,
                    source,
                    reference,
                    gameId ?? null,
                    reason,
                    details ?? null,
                    JSON.stringify(snapshot),
                    now
                ]
            );

            return rows.length === 0 ? { error: 'duplicate' } : { id: rows[0].id };
        });

        if (result.id) {
            this.emit('reportsChanged');
        }

        return result;
    }

    async findUserId(id, username) {
        const userId = toUserId(id);
        const rows =
            userId !== undefined
                ? await this.db.query('SELECT id FROM users WHERE id = $1', [userId])
                : await this.db.query('SELECT id FROM users WHERE lower(username) = lower($1)', [
                      username
                  ]);

        return rows[0]?.id;
    }

    async listReports(status, { limit = 50, offset = 0 } = {}) {
        const [reports, [total]] = await Promise.all([
            this.db.query(
                `SELECT ${ReportColumns} FROM reports r ${ReportJoins}
                WHERE r.status = $1
                ORDER BY r.created_at ${status === 'open' ? 'ASC' : 'DESC'}, r.id
                LIMIT $2 OFFSET $3`,
                [status, limit, offset]
            ),
            this.db.query('SELECT count(*)::int AS count FROM reports WHERE status = $1', [status])
        ]);

        return { reports, total: total.count };
    }

    async getReport(id) {
        const rows = await this.db.query(
            `SELECT ${ReportColumns} FROM reports r ${ReportJoins} WHERE r.id = $1`,
            [id]
        );

        return rows[0];
    }

    async resolveReport(id, { status, note }, moderator, now = new Date()) {
        const open = status === 'open';
        let rows;
        try {
            rows = await this.db.query(
                `UPDATE reports SET status = $2, moderator_note = $3, handled_by = $4, handled_at = $5
                WHERE id = $1 RETURNING id`,
                [id, status, note, open ? null : toUserId(moderator._id), open ? null : now]
            );
        } catch (err) {
            if (err.code === UniqueViolation) {
                return { error: 'alreadyopen' };
            }

            throw err;
        }
        if (rows.length === 0) {
            return undefined;
        }

        this.emit('reportsChanged');

        return { report: await this.getReport(id) };
    }

    async countOpen() {
        const [row] = await this.db.query(
            "SELECT count(*)::int AS count FROM reports WHERE status = 'open'"
        );

        return row.count;
    }

    async purgeOldReports(now = new Date()) {
        const before = (days) => new Date(now.getTime() - days * DayMs);
        const rows = await this.db.query(
            `DELETE FROM reports
            WHERE (status = 'dismissed' AND handled_at < $1) OR (status = 'actioned' AND handled_at < $2)
            RETURNING id`,
            [before(DismissedRetentionDays), before(ActionedRetentionDays)]
        );

        return rows.length;
    }
}

export default ReportService;
