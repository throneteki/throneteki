import AltArtEmailService, {
    renderAltArtEmail
} from '../../../server/services/AltArtEmailService.js';
import EventEmitter from 'events';
import Lobby from '../../../server/lobby.js';

const art = {
    publicId: 'abc123',
    cardCode: '01141',
    cardName: 'Jon Snow',
    cardType: 'character',
    description: 'Painted <live> on stage',
    occasion: 'Worlds 2026'
};

describe('alt art emails', function () {
    it('should link to Alt Arts and show the art, escaping what admins typed', function () {
        const email = renderAltArtEmail({
            appName: 'The Iron Throne',
            publicUrl: 'https://theironthrone.net',
            username: 'ravenmaster',
            art,
            expiresAt: new Date('2026-12-31T23:59:59Z')
        });

        expect(email.subject).toBe('You have received an alternate art card');
        expect(email.text).toContain('https://theironthrone.net/alt-arts');
        expect(email.text).toContain('until 31 December 2026');
        expect(email.html).toContain('https://theironthrone.net/img/cards/alts/abc123-small.png');
        expect(email.text).toContain('for Jon Snow, from Worlds 2026.\nPainted <live> on stage');
        expect(email.html).toContain('Painted &lt;live&gt; on stage');
        expect(email.html).not.toContain('Painted <live>');
    });

    it('should add the message as written, escaped in the HTML', function () {
        const email = renderAltArtEmail({
            appName: 'The Iron Throne',
            publicUrl: 'https://theironthrone.net',
            username: 'ravenmaster',
            art,
            message: 'Thank you for <three> years.\nSee you at Worlds.'
        });

        expect(email.text).toContain('Thank you for <three> years.\nSee you at Worlds.');
        expect(email.html).toContain('Thank you for &lt;three&gt; years.');
        expect(email.html).toContain('white-space:pre-line');
    });

    describe('queue', function () {
        const grant = (grantId, overrides = {}) => ({
            ...art,
            grantId,
            username: `player${grantId}`,
            email: `player${grantId}@example.com`,
            ...overrides
        });

        const setup = (sendEmail) => {
            const altArtService = Object.assign(new EventEmitter(), {
                claimGrantEmail: vi.fn(async (id) => grant(id)),
                markEmailSent: vi.fn(),
                markEmailFailed: vi.fn(),
                getWaitingEmailGrantIds: vi.fn(async () => ['8', '9'])
            });
            const emailService = { sendEmail: vi.fn(sendEmail) };
            const service = new AltArtEmailService(
                { getValue: (key) => ({ appName: 'TIT', origin: 'https://example.com/' })[key] },
                emailService,
                altArtService
            );

            return { altArtService, emailService, service };
        };

        it('should email grants as they are created, recording each one sent', async function () {
            const { altArtService, emailService } = setup(async () => true);

            altArtService.emit('altArtGrantsCreated', ['1', '2']);

            await vi.waitFor(() => expect(altArtService.markEmailSent).toHaveBeenCalledTimes(2));
            expect(emailService.sendEmail.mock.calls.map((call) => call[0])).toEqual([
                'player1@example.com',
                'player2@example.com'
            ]);
            expect(altArtService.markEmailFailed).not.toHaveBeenCalled();
        });

        it('should skip a grant that is already claimed or no longer needs an email', async function () {
            const { altArtService, emailService } = setup(async () => true);
            altArtService.claimGrantEmail.mockImplementation(async (id) =>
                id === '1' ? undefined : grant(id)
            );

            altArtService.emit('altArtGrantsCreated', ['1', '2']);

            await vi.waitFor(() => expect(altArtService.markEmailSent).toHaveBeenCalledWith('2'));
            expect(emailService.sendEmail).toHaveBeenCalledTimes(1);
            expect(altArtService.markEmailSent).toHaveBeenCalledTimes(1);
        });

        it('should record an email that could not be sent, and carry on with the rest', async function () {
            const { altArtService } = setup(async (address) => address !== 'player1@example.com');

            altArtService.emit('altArtGrantsCreated', ['1', '2']);

            await vi.waitFor(() => expect(altArtService.markEmailSent).toHaveBeenCalledWith('2'));
            expect(altArtService.markEmailFailed).toHaveBeenCalledWith('1');
        });

        it('should treat an error from the mail service as a failed email', async function () {
            const { altArtService } = setup(async () => {
                throw new Error('throttled');
            });

            altArtService.emit('altArtGrantsCreated', ['1']);

            await vi.waitFor(() => expect(altArtService.markEmailFailed).toHaveBeenCalledWith('1'));
        });

        it('should send the waiting emails for the script, counting what was sent and failed', async function () {
            const { altArtService, service } = setup(
                async (address) => address !== 'player9@example.com'
            );

            const result = await service.sendWaiting({ artId: '3', perSecond: 100 });

            expect(altArtService.getWaitingEmailGrantIds).toHaveBeenCalledWith('3');
            expect(result).toEqual({ waiting: 2, sent: 1, failed: 1 });
            expect(altArtService.markEmailSent).toHaveBeenCalledWith('8');
            expect(altArtService.markEmailFailed).toHaveBeenCalledWith('9');
        });

        it('should only count the waiting emails on a dry run', async function () {
            const { altArtService, emailService, service } = setup(async () => true);

            const result = await service.sendWaiting({ dryRun: true });

            expect(result).toEqual({ waiting: 2, sent: 0, failed: 0 });
            expect(altArtService.claimGrantEmail).not.toHaveBeenCalled();
            expect(emailService.sendEmail).not.toHaveBeenCalled();
        });

        it('should send no more than ten emails a second', async function () {
            const { altArtService } = setup(async () => true);
            const started = Date.now();

            altArtService.emit('altArtGrantsCreated', ['1', '2', '3', '4']);

            await vi.waitFor(() => expect(altArtService.markEmailSent).toHaveBeenCalledTimes(4));
            expect(Date.now() - started).toBeGreaterThanOrEqual(300);
        });
    });
});

describe('lobby alt art notices', function () {
    it('should tell only the players who were sent an art', function () {
        const send = (name) => ({ user: { username: name }, send: vi.fn() });
        const lobby = Object.create(Lobby.prototype);
        lobby.sockets = { a: send('ravenmaster'), b: send('lady'), c: { send: vi.fn() } };

        lobby.onAltArtsSent(['ravenmaster']);

        expect(lobby.sockets.a.send).toHaveBeenCalledWith('altartspending');
        expect(lobby.sockets.b.send).not.toHaveBeenCalled();
        expect(lobby.sockets.c.send).not.toHaveBeenCalled();
    });

    describe('admin updates', function () {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());

        it('should tell admins who can manage alt arts, at most once a second for each change', function () {
            const socket = (permissions) => ({
                user: { username: 'x', permissions },
                send: vi.fn()
            });
            const lobby = Object.create(Lobby.prototype);
            lobby.altArtAdminUpdates = new Map();
            lobby.sockets = {
                admin: socket({ canManageAltArts: true }),
                other: socket({ canManageUsers: true }),
                guest: { send: vi.fn() }
            };

            lobby.notifyAltArtAdmins('art:7', 'altartchanged', '7');
            lobby.notifyAltArtAdmins('art:7', 'altartchanged', '7');
            lobby.notifyAltArtAdmins('art:8', 'altartchanged', '8');
            expect(lobby.sockets.admin.send).not.toHaveBeenCalled();

            vi.advanceTimersByTime(1000);
            lobby.notifyAltArtAdmins('art:7', 'altartchanged', '7');
            lobby.notifyAltArtAdmins('grants', 'altartgrantschanged');
            vi.advanceTimersByTime(1000);

            expect(lobby.sockets.admin.send.mock.calls).toEqual([
                ['altartchanged', '7'],
                ['altartchanged', '8'],
                ['altartchanged', '7'],
                ['altartgrantschanged']
            ]);
            expect(lobby.sockets.other.send).not.toHaveBeenCalled();
            expect(lobby.sockets.guest.send).not.toHaveBeenCalled();
        });
    });
});
