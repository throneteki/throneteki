import AltArtEmailService, {
    renderAltArtEmail
} from '../../../server/services/AltArtEmailService.js';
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

        expect(email.subject).toBe("You've received an alternate art for Jon Snow");
        expect(email.text).toContain('https://theironthrone.net/alt-arts');
        expect(email.text).toContain('until 31 December 2026');
        expect(email.html).toContain('https://theironthrone.net/img/cards/alts/abc123-small.png');
        expect(email.text).toContain('for Jon Snow, from Worlds 2026.\nPainted <live> on stage');
        expect(email.html).toContain('Painted &lt;live&gt; on stage');
        expect(email.html).not.toContain('Painted <live>');
    });

    it('should only email verified players, and record each email sent', async function () {
        const emailService = { sendEmail: vi.fn().mockResolvedValue(true) };
        const altArtService = { markEmailSent: vi.fn() };
        const service = new AltArtEmailService(
            { getValue: (key) => ({ appName: 'TIT', origin: 'https://example.com/' })[key] },
            emailService,
            altArtService
        );

        await service.sendGrantEmails(art, [
            { username: 'ravenmaster', email: 'raven@example.com', verified: true, grantId: '1' },
            { username: 'lady', email: 'lady@example.com', verified: false, grantId: '2' }
        ]);

        expect(emailService.sendEmail).toHaveBeenCalledTimes(1);
        expect(emailService.sendEmail.mock.calls[0][0]).toBe('raven@example.com');
        expect(altArtService.markEmailSent).toHaveBeenCalledWith('1');
    });

    it('should not record an email that failed to send', async function () {
        const altArtService = { markEmailSent: vi.fn() };
        const service = new AltArtEmailService(
            { getValue: () => undefined },
            { sendEmail: vi.fn().mockResolvedValue(false) },
            altArtService
        );

        await service.sendGrantEmails(art, [
            { username: 'ravenmaster', email: 'raven@example.com', verified: true, grantId: '1' }
        ]);

        expect(altArtService.markEmailSent).not.toHaveBeenCalled();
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
});
