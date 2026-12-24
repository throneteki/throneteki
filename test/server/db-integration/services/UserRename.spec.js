import db, { resetDatabase } from '../helpers/database.js';
import UserService from '../../../../server/services/UserService.js';

describe('Renaming users', function () {
    /** @type {UserService} */
    let service;
    let ids;

    const addUser = async (username) => {
        const rows = await db.query(
            'INSERT INTO users (username, registered_at, verified) VALUES ($1, now(), true) RETURNING id',
            [username]
        );

        return rows[0].id;
    };

    const blockListOf = async (userId) =>
        (
            await db.query(
                'SELECT blocked_username FROM user_blocks WHERE user_id = $1 ORDER BY blocked_username',
                [userId]
            )
        ).map((row) => row.blocked_username);

    beforeEach(async function () {
        await resetDatabase();
        service = new UserService({ getValue: () => undefined });
        ids = { rude: await addUser('RudeName'), other: await addUser('Other') };
        await db.query(
            "INSERT INTO user_blocks (user_id, blocked_username) VALUES ($1, 'rudename')",
            [ids.other]
        );
        await db.query(
            "INSERT INTO refresh_tokens (user_id, token_id, token, expires_at) VALUES ($1, 'id', 'token', now() + interval '1 day')",
            [ids.rude]
        );
    });

    it('should rename a user, keep blocks of them and sign them out', async function () {
        const renamed = vi.fn();
        service.on('onUserRenamed', renamed);

        const result = await service.forceRename('rudename', 'player-123456');

        expect(result).toEqual({ oldUsername: 'RudeName', username: 'player-123456' });
        expect((await service.getUserById(ids.rude)).username).toBe('player-123456');
        expect(await blockListOf(ids.other)).toEqual(['player-123456']);
        expect(
            await db.query('SELECT 1 FROM refresh_tokens WHERE user_id = $1', [ids.rude])
        ).toEqual([]);
        expect(renamed).toHaveBeenCalledWith({
            oldUsername: 'RudeName',
            newUsername: 'player-123456'
        });
    });

    it('should refuse a name someone else has, whatever its case', async function () {
        expect(await service.forceRename('RudeName', 'OTHER')).toEqual({
            error: 'An account with that name already exists, please choose another'
        });
        expect((await service.getUserById(ids.rude)).username).toBe('RudeName');
    });

    it('should let a user be renamed to a different case of their own name', async function () {
        expect((await service.forceRename('RudeName', 'rudename')).username).toBe('rudename');
    });

    it('should refuse to rename a user to the name they already have', async function () {
        const renamed = vi.fn();
        service.on('onUserRenamed', renamed);

        expect(await service.forceRename('rudename', 'RudeName')).toEqual({
            error: 'That is already their username'
        });
        expect(renamed).not.toHaveBeenCalled();
        expect(
            await db.query('SELECT 1 FROM refresh_tokens WHERE user_id = $1', [ids.rude])
        ).toHaveLength(1);
    });

    it('should say when there is no such user', async function () {
        expect(await service.forceRename('Nobody', 'player-1')).toEqual({
            error: 'User not found'
        });
    });

    it('should keep one block when the blocker had blocked both names', async function () {
        await addUser('Taken');
        await db.query(
            "INSERT INTO user_blocks (user_id, blocked_username) VALUES ($1, 'player-1')",
            [ids.other]
        );

        await service.forceRename('RudeName', 'player-1');

        expect(await blockListOf(ids.other)).toEqual(['player-1']);
    });
});
