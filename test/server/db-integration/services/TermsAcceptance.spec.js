import db, { resetDatabase } from '../helpers/database.js';
import UserService from '../../../../server/services/UserService.js';
import { CurrentTermsVersion } from '../../../../server/terms.js';

describe('Accepting the terms', function () {
    /** @type {UserService} */
    let service;

    const addExisting = async () => {
        const rows = await db.query(
            "INSERT INTO users (username, registered_at, verified) VALUES ('Existing', now(), true) RETURNING id"
        );

        return rows[0].id;
    };

    beforeEach(async function () {
        await resetDatabase();
        service = new UserService({ getValue: () => undefined });
    });

    it('should ask an existing user to accept the terms until they do', async function () {
        const id = await addExisting();

        expect((await service.getUserById(id)).mustAcceptTerms).toBe(true);

        const now = new Date('2026-12-16T12:00:00Z');
        await service.acceptTerms('existing', CurrentTermsVersion, now);

        const user = await service.getUserById(id);
        expect(user.mustAcceptTerms).toBe(false);
        expect(user.getWireSafeDetails().mustAcceptTerms).toBe(false);
        const [saved] = await db.query('SELECT terms_accepted_at FROM users WHERE id = $1', [id]);
        expect(saved.terms_accepted_at.getTime()).toBe(now.getTime());
    });

    it('should ask again when the terms change', async function () {
        const id = await addExisting();
        await service.acceptTerms('Existing', CurrentTermsVersion - 1);

        expect((await service.getUserById(id)).getWireSafeDetails().mustAcceptTerms).toBe(true);
    });

    it('should count registering as accepting the terms', async function () {
        const registered = new Date();
        const user = await service.addUser({
            username: 'Newcomer',
            password: 'hash',
            email: 'newcomer@example.com',
            registered,
            verified: true,
            termsVersion: CurrentTermsVersion,
            termsAcceptedAt: registered
        });

        expect((await service.getUserById(user._id)).mustAcceptTerms).toBe(false);
    });
});
