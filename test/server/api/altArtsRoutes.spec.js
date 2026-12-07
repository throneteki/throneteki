import express from 'express';

const { redeemCode } = vi.hoisted(() => ({ redeemCode: vi.fn() }));

vi.mock('passport', () => ({
    default: {
        authenticate: () => (req, res, next) => {
            const user = req.headers['x-test-user'];
            if (!user) {
                return res.status(401).send({ success: false, message: 'Unauthorized' });
            }

            req.user = JSON.parse(user);
            next();
        }
    }
}));

vi.mock('../../../server/services/ServiceFactory.js', () => ({
    default: {
        configService: () => ({ getValue: () => undefined }),
        altArtService: () => ({ redeemCode }),
        altArtEmailService: () => ({})
    }
}));

vi.mock('../../../server/log.js', () => ({
    default: { warn: vi.fn(), error: vi.fn(), info: vi.fn() }
}));

async function startServer() {
    const { init } = await import('../../../server/api/altArts.js');
    const app = express();
    app.use(express.json());
    init(app);

    const httpServer = await new Promise((resolve) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });

    return { httpServer, baseUrl: `http://127.0.0.1:${httpServer.address().port}` };
}

const stopServer = (httpServer) => new Promise((resolve) => httpServer.close(resolve));

const postAs = (baseUrl, path, body, user) =>
    fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-test-user': JSON.stringify(user) },
        body: JSON.stringify(body)
    });

describe('alt art redeem route', function () {
    let httpServer;
    let baseUrl;

    const player = { _id: 7, username: 'tully', verified: true, permissions: {} };

    const redeem = async (code, user = player) => {
        const response = await postAs(
            baseUrl,
            `/api/account/${user.username}/alt-arts/redeem-code`,
            { code },
            user
        );

        return { status: response.status, body: await response.json() };
    };

    beforeEach(async () => {
        vi.resetModules();
        redeemCode.mockReset();
        ({ httpServer, baseUrl } = await startServer());
    });

    afterEach(() => stopServer(httpServer));

    it('gives every failure the same reply, whatever the reason', async function () {
        const replies = [];
        for (const reason of ['not_found', 'expired', 'revoked', 'locked', 'retired']) {
            redeemCode.mockResolvedValueOnce({ success: false, reason });
            replies.push((await redeem('ABCDE-FGHJK-MNPQR-STVWX')).body);
        }

        expect(replies).toEqual(Array(5).fill({ success: false, message: 'Code not valid' }));
    });

    it('says so when the player already owns the art', async function () {
        redeemCode.mockResolvedValueOnce({ success: false, reason: 'already_owned' });

        const { body } = await redeem('ABCDE-FGHJK-MNPQR-STVWX');

        expect(body).toEqual({
            success: false,
            message: 'You already have this art. The code is still unused.'
        });
    });

    it('never puts the code or the reason in the reply', async function () {
        redeemCode.mockResolvedValueOnce({ success: false, reason: 'revoked' });

        const { body } = await redeem('ABCDE-FGHJK-MNPQR-STVWX');

        expect(JSON.stringify(body)).not.toMatch(/ABCDE|revoked/);
    });

    it('turns away unverified players before looking at the code', async function () {
        const { status } = await redeem('ABCDE', { ...player, verified: false });

        expect(status).toBe(403);
        expect(redeemCode).not.toHaveBeenCalled();
    });

    it("refuses a player redeeming on another account's path", async function () {
        const response = await postAs(
            baseUrl,
            '/api/account/someoneelse/alt-arts/redeem-code',
            { code: 'ABCDE' },
            player
        );

        expect(response.status).toBe(403);
        expect(redeemCode).not.toHaveBeenCalled();
    });

    it('stops a player after ten failed attempts, and counts only failures', async function () {
        redeemCode.mockResolvedValue({ success: false, reason: 'not_found' });

        for (let attempt = 0; attempt < 10; attempt++) {
            expect((await redeem('WRONG')).status).toBe(200);
        }

        const blocked = await redeem('WRONG');
        expect(blocked.status).toBe(429);
        expect(blocked.body.success).toBe(false);
        expect(redeemCode).toHaveBeenCalledTimes(10);
    });

    it('does not count successful redeems towards the limit', async function () {
        redeemCode.mockResolvedValue({ success: true, grant: { _id: 1 } });

        for (let attempt = 0; attempt < 25; attempt++) {
            expect((await redeem('GOOD')).status).toBe(200);
        }
    });

    it('stops one address after twenty failed attempts across accounts', async function () {
        redeemCode.mockResolvedValue({ success: false, reason: 'not_found' });

        for (let attempt = 0; attempt < 20; attempt++) {
            const user = { ...player, username: `guesser${attempt}` };
            expect((await redeem('WRONG', user)).status).toBe(200);
        }

        const blocked = await redeem('WRONG', { ...player, username: 'guesser99' });
        expect(blocked.status).toBe(429);
    });
});

describe('alt art account send routes', function () {
    let httpServer;
    let baseUrl;

    const call = (path, user) => postAs(baseUrl, path, { usernames: ['someone'] }, user);

    beforeEach(async () => {
        vi.resetModules();
        ({ httpServer, baseUrl } = await startServer());
    });

    afterEach(() => stopServer(httpServer));

    for (const path of ['/api/alt-arts/1/grants', '/api/alt-arts/1/grants/preview']) {
        it(`keeps ${path} from senders who cannot manage users`, async function () {
            const sender = { _id: 1, username: 'sender', permissions: { canSendAltArts: true } };

            expect((await call(path, sender)).status).toBe(403);
        });
    }

    it('keeps account sending from users who can manage users but not send arts', async function () {
        const admin = { _id: 2, username: 'admin', permissions: { canManageUsers: true } };

        expect((await call('/api/alt-arts/1/grants', admin)).status).toBe(403);
    });
});
