import express from 'express';

const { redeemCode, artService, storage, emailService } = vi.hoisted(() => ({
    redeemCode: vi.fn(),
    artService: {},
    storage: {},
    emailService: {}
}));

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
        altArtService: () => ({ redeemCode, ...artService }),
        altArtEmailService: () => emailService,
        altArtStorageService: () => storage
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
        it(`keeps ${path} from alt art managers who cannot manage users`, async function () {
            const manager = {
                _id: 1,
                username: 'manager',
                permissions: { canManageAltArts: true }
            };

            expect((await call(path, manager)).status).toBe(403);
        });
    }

    it('keeps the list of every eligible account from alt art managers who cannot manage users', async function () {
        const manager = { _id: 1, username: 'manager', permissions: { canManageAltArts: true } };
        const response = await fetch(`${baseUrl}/api/alt-arts/1/recipients/eligible`, {
            headers: { 'x-test-user': JSON.stringify(manager) }
        });

        expect(response.status).toBe(403);
    });

    it('keeps account sending from users who can manage users but not alt arts', async function () {
        const admin = { _id: 2, username: 'admin', permissions: { canManageUsers: true } };

        expect((await call('/api/alt-arts/1/grants', admin)).status).toBe(403);
    });
});

describe('alt art image routes', function () {
    let httpServer;
    let baseUrl;
    let png;

    const manager = { _id: 3, username: 'curator', permissions: { canManageAltArts: true } };
    const draft = {
        _id: '5',
        publicId: 'oldimage',
        cardCode: '01141',
        cardType: 'character',
        status: 'draft'
    };

    const makePng = async (width, height) => {
        const { Jimp } = await import('jimp');
        return new Jimp({ width, height, color: 0x336699ff }).getBuffer('image/png');
    };

    const send = (method, path, { image, fields = {} } = {}) => {
        const form = new FormData();
        for (const [name, value] of Object.entries({
            cardCode: '01141',
            occasionText: 'Winter Tour',
            ...fields
        })) {
            form.append(name, value);
        }

        if (image) {
            form.append('image', new Blob([image], { type: 'image/png' }), 'art.png');
        }

        return fetch(`${baseUrl}${path}`, {
            method,
            headers: { 'x-test-user': JSON.stringify(manager) },
            body: method === 'DELETE' ? undefined : form
        });
    };

    beforeAll(async () => {
        png = await makePng(304, 419);
    });

    beforeEach(async () => {
        vi.resetModules();
        Object.assign(artService, {
            checkCardCode: vi.fn(async (code) => (code === '01188' ? 'plot' : 'character')),
            resolveOccasion: vi.fn(async () => 'Winter Tour'),
            createArt: vi.fn(async (art) => ({ _id: '9', ...art })),
            updateArt: vi.fn(async (id, art) => ({ ...draft, ...art })),
            getArt: vi.fn(async () => draft),
            deleteArt: vi.fn(async () => draft.publicId)
        });
        Object.assign(storage, {
            isEnabled: true,
            save: vi.fn(async () => {}),
            delete: vi.fn(async () => {}),
            imageUrl: (publicId) => `https://bucket.example.com/alts/${publicId}-full.png`
        });
        ({ httpServer, baseUrl } = await startServer());
    });

    afterEach(() => stopServer(httpServer));

    it('stores a new art image in full and small, then saves the art with its link', async function () {
        const response = await send('POST', '/api/alt-arts', { image: png });
        const body = await response.json();

        expect(response.status).toBe(200);
        const [publicId, images] = storage.save.mock.calls[0];
        expect(images.full.subarray(1, 4).toString('ascii')).toBe('PNG');
        expect(images.small.subarray(1, 4).toString('ascii')).toBe('PNG');
        expect(artService.createArt).toHaveBeenCalledWith(
            expect.objectContaining({ publicId, width: 304, height: 419, cardCode: '01141' }),
            manager._id
        );
        expect(body.data.imageUrl).toBe(`https://bucket.example.com/alts/${publicId}-full.png`);
    });

    it('refuses a new art without an image, or with one that cannot be read, storing nothing', async function () {
        const missing = await send('POST', '/api/alt-arts');
        const unreadable = await send('POST', '/api/alt-arts', {
            image: Buffer.from('GIF89a'.padEnd(64, ' '), 'ascii')
        });

        expect(missing.status).toBe(400);
        expect((await missing.json()).message).toBe('Image is required.');
        expect(unreadable.status).toBe(400);
        expect((await unreadable.json()).message).toMatch(/could not be read/);
        expect(storage.save).not.toHaveBeenCalled();
        expect(artService.createArt).not.toHaveBeenCalled();
    });

    it('accepts an image of another shape, stretched to the card', async function () {
        const response = await send('POST', '/api/alt-arts', { image: await makePng(500, 419) });

        expect(response.status).toBe(200);
        expect(artService.createArt).toHaveBeenCalledWith(
            expect.objectContaining({ width: 304, height: 419 }),
            manager._id
        );
    });

    it('checks the occasion before any image work', async function () {
        const { AltArtError } = await import('../../../server/services/AltArtService.js');
        artService.resolveOccasion.mockRejectedValue(new AltArtError('That event does not exist'));

        const response = await send('POST', '/api/alt-arts', { image: png });

        expect(response.status).toBe(400);
        expect((await response.json()).message).toBe('That event does not exist');
        expect(storage.save).not.toHaveBeenCalled();
    });

    it('refuses an image over 15 MB before reading it', async function () {
        const response = await send('POST', '/api/alt-arts', {
            image: Buffer.alloc(15 * 1024 * 1024 + 1)
        });

        expect(response.status).toBe(400);
        expect((await response.json()).message).toMatch(/too large/);
        expect(storage.save).not.toHaveBeenCalled();
    });

    it('saves nothing when the image cannot be stored', async function () {
        const { AltArtImageError } = await import('../../../server/altArtImages.js');
        storage.save.mockRejectedValue(
            new AltArtImageError('The image could not be uploaded. Try again later.')
        );

        const response = await send('POST', '/api/alt-arts', { image: png });

        expect(response.status).toBe(400);
        expect((await response.json()).message).toMatch(/could not be uploaded/);
        expect(artService.createArt).not.toHaveBeenCalled();
    });

    it('deletes the stored images again when the art cannot be saved', async function () {
        artService.createArt.mockRejectedValue(new Error('database down'));

        const response = await send('POST', '/api/alt-arts', { image: png });

        expect(response.status).toBe(500);
        const [publicId] = storage.save.mock.calls[0];
        expect(storage.delete).toHaveBeenCalledWith(publicId);
    });

    it('replaces a draft image, then deletes the old one', async function () {
        const response = await send('PUT', '/api/alt-arts/5', { image: png });

        expect(response.status).toBe(200);
        const [publicId] = storage.save.mock.calls[0];
        expect(publicId).not.toBe(draft.publicId);
        expect(artService.updateArt).toHaveBeenCalledWith(
            '5',
            expect.objectContaining({ publicId, width: 304, height: 419 }),
            manager._id
        );
        expect(storage.delete).toHaveBeenCalledWith(draft.publicId);
        expect(storage.delete).not.toHaveBeenCalledWith(publicId);
    });

    it('keeps a draft image when only the details change', async function () {
        const response = await send('PUT', '/api/alt-arts/5', {
            fields: { artist: 'A. Painter' }
        });

        expect(response.status).toBe(200);
        expect(artService.updateArt).toHaveBeenCalledWith(
            '5',
            expect.not.objectContaining({ publicId: expect.anything() }),
            manager._id
        );
        expect(storage.save).not.toHaveBeenCalled();
        expect(storage.delete).not.toHaveBeenCalled();
    });

    it('needs a new image when a draft moves to a card of the other orientation', async function () {
        const response = await send('PUT', '/api/alt-arts/5', { fields: { cardCode: '01188' } });

        expect(response.status).toBe(400);
        expect((await response.json()).message).toMatch(/orientation of this card/);
        expect(artService.updateArt).not.toHaveBeenCalled();
    });

    it('deletes a draft and its images', async function () {
        const response = await send('DELETE', '/api/alt-arts/5');

        expect(response.status).toBe(200);
        expect(artService.deleteArt).toHaveBeenCalledWith('5');
        expect(storage.delete).toHaveBeenCalledWith(draft.publicId);
    });

    it('keeps the images of an art that is not a draft', async function () {
        const { AltArtError } = await import('../../../server/services/AltArtService.js');
        artService.deleteArt.mockRejectedValue(new AltArtError('Only draft arts can be deleted'));

        const response = await send('DELETE', '/api/alt-arts/5');

        expect(response.status).toBe(400);
        expect((await response.json()).message).toBe('Only draft arts can be deleted');
        expect(storage.delete).not.toHaveBeenCalled();
    });
});

describe('alt art send routes', function () {
    let httpServer;
    let baseUrl;

    const sender = {
        _id: 4,
        username: 'herald',
        permissions: { canManageAltArts: true, canManageUsers: true }
    };
    const send = { _id: '12', status: 'running', total: 2, processed: 0 };

    beforeEach(async () => {
        vi.resetModules();
        Object.assign(artService, {
            createSend: vi.fn(async () => send),
            startSend: vi.fn(),
            retrySend: vi.fn(async () => ({ ...send, status: 'running' })),
            retrySendEmails: vi.fn(async () => ['3', '5']),
            getArt: vi.fn(async () => ({ _id: '1', cardName: 'Jon Snow' })),
            getSends: vi.fn(async () => [send]),
            countSends: vi.fn(async () => 31)
        });
        Object.assign(emailService, {
            enqueue: vi.fn(),
            render: vi.fn(() => ({ subject: 'Subject', html: '<p>Email</p>', text: 'Email' }))
        });
        ({ httpServer, baseUrl } = await startServer());
    });

    afterEach(() => stopServer(httpServer));

    it('saves a send and starts it in the background, answering at once', async function () {
        const response = await postAs(
            baseUrl,
            '/api/alt-arts/1/grants',
            { usernames: ['raven', 'lady'], message: '  Welcome to the realm  ' },
            sender
        );

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual(send);
        expect(artService.createSend).toHaveBeenCalledWith(
            '1',
            ['raven', 'lady'],
            { expiresAt: null, note: null, message: 'Welcome to the realm' },
            sender._id
        );
        expect(artService.startSend).toHaveBeenCalledWith('12');
    });

    it('refuses a message over 500 characters', async function () {
        const response = await postAs(
            baseUrl,
            '/api/alt-arts/1/grants',
            { usernames: ['raven'], message: 'x'.repeat(501) },
            sender
        );

        expect(response.status).toBe(400);
        expect((await response.json()).message).toMatch(/message can be at most 500/);
        expect(artService.createSend).not.toHaveBeenCalled();
    });

    const getAs = (path) =>
        fetch(`${baseUrl}${path}`, { headers: { 'x-test-user': JSON.stringify(sender) } });

    it('lists the sends worth watching, keeping only well-formed ids', async function () {
        const response = await getAs('/api/alt-art-sends?active=1&keep=3,x,5');

        expect((await response.json()).data).toEqual({ sends: [send] });
        expect(artService.getSends).toHaveBeenCalledWith({ active: true, keep: ['3', '5'] });
    });

    it('lists every send a page at a time, with the total', async function () {
        const response = await getAs('/api/alt-art-sends?page=2&pageSize=20');

        expect((await response.json()).data).toEqual({ sends: [send], total: 31, pageSize: 20 });
        expect(artService.getSends).toHaveBeenCalledWith({ limit: 20, offset: 20 });
    });

    it('retries a failed send in the background', async function () {
        const response = await postAs(baseUrl, '/api/alt-art-sends/12/retry', {}, sender);

        expect(response.status).toBe(200);
        expect(artService.retrySend).toHaveBeenCalledWith('12');
        expect(artService.startSend).toHaveBeenCalledWith('12');
    });

    it('queues a send’s failed emails again', async function () {
        const response = await postAs(baseUrl, '/api/alt-art-sends/12/retry-emails', {}, sender);

        expect((await response.json()).data).toEqual({ retried: 2 });
        expect(emailService.enqueue).toHaveBeenCalledWith(['3', '5']);
    });

    it('previews the email for the admin, with the message', async function () {
        const response = await postAs(
            baseUrl,
            '/api/alt-arts/1/email-preview',
            { message: 'Welcome' },
            sender
        );

        expect((await response.json()).data).toEqual({ subject: 'Subject', html: '<p>Email</p>' });
        expect(emailService.render).toHaveBeenCalledWith(
            expect.objectContaining({ username: 'herald', message: 'Welcome' })
        );
    });
});
