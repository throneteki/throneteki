import db, { resetDatabase } from '../helpers/database.js';
import AltArtService, { AltArtError } from '../../../../server/services/AltArtService.js';
import { newPublicId } from '../../../../server/altArtImages.js';

describe('Postgres AltArtService', function () {
    beforeEach(async function () {
        await resetDatabase();

        this.service = new AltArtService({ getValue: () => 'test-secret' });

        await db.query(
            `INSERT INTO cards (code, data) VALUES
                ('01141', '{"name": "Jon Snow", "type": "character", "faction": "thenightswatch"}'),
                ('01008', '{"name": "Wildfire Assault", "type": "plot", "faction": "neutral"}'),
                ('01206', '{"name": "Master of Whispers", "type": "title", "faction": "neutral"}')`
        );

        const addUser = async (username, verified = true) =>
            String(
                (
                    await db.query(
                        'INSERT INTO users (username, email, verified) VALUES ($1, $2, $3) RETURNING id',
                        [username, `${username}@example.com`, verified]
                    )
                )[0].id
            );

        this.admin = await addUser('Admin');
        this.raven = await addUser('ravenmaster');
        this.lady = await addUser('lady_of_lys');

        this.addArt = async (overrides = {}) => {
            const art = await this.service.createArt(
                {
                    cardCode: '01141',
                    description: 'Painted for the winter tour',
                    artist: 'A. Painter',
                    publicId: newPublicId(),
                    width: 608,
                    height: 838,
                    occasionText: 'Winter Tour 2025',
                    ...overrides
                },
                this.admin
            );

            return overrides.draft ? art : this.service.setArtStatus(art._id, 'active', this.admin);
        };

        this.sendTo = async (artId, usernames, options = {}) => {
            const [{ last }] = await db.query(
                'SELECT COALESCE(max(id), 0)::text AS last FROM alt_art_grants'
            );
            const result = await this.service.sendArt(artId, usernames, options, this.admin);
            const sent = await db.query(
                `SELECT g.id::text AS "grantId", u.username FROM alt_art_grants g
                JOIN users u ON u.id = g.user_id WHERE g.id > $1 ORDER BY g.id`,
                [last]
            );

            return { result, sent };
        };

        this.grantStatus = async (id) =>
            (await db.query('SELECT status, in_use FROM alt_art_grants WHERE id = $1', [id]))[0];
    });

    describe('arts', function () {
        it('should create a draft with its image and the card details', async function () {
            const art = await this.addArt({ draft: true });

            expect(art).toEqual(
                expect.objectContaining({
                    cardCode: '01141',
                    cardName: 'Jon Snow',
                    cardType: 'character',
                    status: 'draft',
                    occasion: 'Winter Tour 2025',
                    publicId: expect.stringMatching(/^[\w-]{22}$/),
                    width: 608,
                    height: 838,
                    imageUploadedAt: expect.any(Date)
                })
            );
        });

        it('should label an art with its event, and keep the label when the event is deleted', async function () {
            const [event] = await db.query(
                "INSERT INTO events (name) VALUES ('Worlds 2026') RETURNING id"
            );
            const art = await this.addArt({
                occasionEventId: String(event.id),
                occasionText: undefined
            });

            expect(art.occasion).toBe('Worlds 2026');

            await db.query("UPDATE events SET name = 'World Championship 2026'");
            expect((await this.service.getArt(art._id)).occasion).toBe('World Championship 2026');

            await db.query('DELETE FROM events');
            expect((await this.service.getArt(art._id)).occasion).toBe('Worlds 2026');
        });

        it('should accept faction cards and refuse titles and unknown cards', async function () {
            await expect(this.addArt({ cardCode: 'stark' })).resolves.toEqual(
                expect.objectContaining({ cardType: 'faction', cardName: 'House Stark' })
            );
            await expect(this.addArt({ cardCode: '01206' })).rejects.toThrow(AltArtError);
            await expect(this.addArt({ cardCode: '99999' })).rejects.toThrow(AltArtError);
        });

        it('should only edit draft arts', async function () {
            const draft = await this.addArt({ draft: true });
            const active = await this.addArt();
            const edit = (art) =>
                this.service.updateArt(
                    art._id,
                    { ...art, cardCode: '01008', occasionText: 'Edited' },
                    this.admin
                );

            await expect(edit(draft)).resolves.toEqual(
                expect.objectContaining({ cardCode: '01008', occasion: 'Edited' })
            );
            await expect(edit(active)).rejects.toThrow('Only draft arts can be edited');

            await this.service.setArtStatus(active._id, 'retired', this.admin);
            await expect(edit(active)).rejects.toThrow('Only draft arts can be edited');
        });

        it('should replace a draft image, and keep it when only the details change', async function () {
            const draft = await this.addArt({ draft: true });
            const details = { cardCode: '01141', occasionText: 'Edited' };

            const kept = await this.service.updateArt(draft._id, details, this.admin);
            expect(kept).toEqual(
                expect.objectContaining({
                    publicId: draft.publicId,
                    width: 608,
                    occasion: 'Edited'
                })
            );
            expect(kept.imageUploadedAt).toEqual(draft.imageUploadedAt);

            const replaced = await this.service.updateArt(
                draft._id,
                { ...details, publicId: 'newimage', width: 912, height: 1257 },
                this.admin
            );
            expect(replaced).toEqual(
                expect.objectContaining({ publicId: 'newimage', width: 912, height: 1257 })
            );
            expect(replaced.imageUploadedAt.getTime()).toBeGreaterThanOrEqual(
                draft.imageUploadedAt.getTime()
            );
        });

        it('should delete draft arts only, giving back the image to remove', async function () {
            const draft = await this.addArt({ draft: true });
            const active = await this.addArt();

            await expect(this.service.deleteArt(draft._id)).resolves.toBe(draft.publicId);
            expect(await this.service.getArt(draft._id)).toBeUndefined();

            await expect(this.service.deleteArt(active._id)).rejects.toThrow(
                'Only draft arts can be deleted'
            );
            await this.service.setArtStatus(active._id, 'retired', this.admin);
            await expect(this.service.deleteArt(active._id)).rejects.toThrow(
                'Only draft arts can be deleted'
            );
            expect(await this.service.getArt(active._id)).toEqual(
                expect.objectContaining({ status: 'retired' })
            );
        });

        it('should only send active arts', async function () {
            const art = await this.addArt({ draft: true });

            await expect(this.sendTo(art._id, ['ravenmaster'], {}, this.admin)).rejects.toThrow(
                'Only active arts can be sent'
            );

            await this.service.setArtStatus(art._id, 'active', this.admin);
            await this.service.setArtStatus(art._id, 'retired', this.admin);

            await expect(this.service.generateCodes(art._id, 1, {}, this.admin)).rejects.toThrow(
                'Only active arts can be sent'
            );
        });
    });

    describe('sending', function () {
        beforeEach(async function () {
            await db.query(
                `INSERT INTO users (username, email, verified)
                SELECT 'player' || n, 'player' || n || '@example.com', true FROM generate_series(1, 260) n`
            );
        });

        it('should send to every named account in one go, with the message on each grant', async function () {
            const art = await this.addArt();
            const names = Array.from({ length: 260 }, (_, index) => `player${index + 1}`);

            const { result, sent } = await this.sendTo(art._id, [...names, 'nobody'], {
                message: 'Welcome'
            });

            expect(result).toEqual({ sent: 260 });
            expect(sent).toHaveLength(260);
            const [{ count }] = await db.query(
                "SELECT count(*)::int AS count FROM alt_art_grants WHERE message = 'Welcome'"
            );
            expect(count).toBe(260);
        });

        it('should send to 1,000 accounts at once, and refuse 1,001 before sending any', async function () {
            const art = await this.addArt();
            await db.query(
                `INSERT INTO users (username, email, verified)
                SELECT 'extra' || n, 'extra' || n || '@example.com', true FROM generate_series(1, 741) n`
            );
            const names = [
                ...Array.from({ length: 260 }, (_, index) => `player${index + 1}`),
                ...Array.from({ length: 741 }, (_, index) => `extra${index + 1}`)
            ];

            await expect(this.sendTo(art._id, names)).rejects.toThrow(
                'An art can be sent to at most 1,000 accounts at once'
            );
            const [{ count }] = await db.query('SELECT count(*)::int AS count FROM alt_art_grants');
            expect(count).toBe(0);

            expect((await this.sendTo(art._id, names.slice(1))).result).toEqual({ sent: 1000 });
        });

        it('should refuse an empty send, and one whose accounts all have the art or do not exist', async function () {
            const art = await this.addArt();
            await this.sendTo(art._id, ['player1']);

            await expect(this.service.sendArt(art._id, [' ', ''], {}, this.admin)).rejects.toThrow(
                'Add at least one account'
            );
            await expect(
                this.service.sendArt(art._id, ['player1', 'nobody'], {}, this.admin)
            ).rejects.toThrow(
                'Every account listed already has this art, is not verified, or does not exist'
            );
        });

        it('should tell the lobby which players got the art, and queue their emails', async function () {
            const art = await this.addArt();
            const sentTo = vi.fn();
            const created = vi.fn();
            this.service.on('altArtsSent', sentTo);
            this.service.on('altArtGrantsCreated', created);

            const { sent } = await this.sendTo(art._id, ['player1', 'player2']);

            expect(sentTo).toHaveBeenCalledWith(['player1', 'player2']);
            expect(created).toHaveBeenCalledWith(sent.map((grant) => grant.grantId));
        });

        it('should send to every verified, enabled account without the art, once', async function () {
            const art = await this.addArt();
            await db.query("UPDATE users SET verified = false WHERE username = 'player1'");
            await db.query("UPDATE users SET disabled = true WHERE username = 'player2'");
            await this.sendTo(art._id, ['player3']);

            const everyone = await this.service.countEveryoneWithout(art._id);

            expect(everyone.total).toBe(260);
            expect(everyone.sample).toHaveLength(10);
            expect(everyone.sample).not.toContain('player3');

            await expect(
                this.service.grantToEveryone(art._id, { message: 'For everyone' }, this.admin)
            ).resolves.toBe(260);
            await expect(this.service.grantToEveryone(art._id, {}, this.admin)).resolves.toBe(0);

            const granted = (
                await db.query(
                    `SELECT u.username FROM alt_art_grants g JOIN users u ON u.id = g.user_id
                    WHERE g.message = 'For everyone'`
                )
            ).map((row) => row.username);
            expect(granted).toHaveLength(260);
            expect(granted).not.toEqual(
                expect.arrayContaining([expect.stringMatching(/^player[123]$/)])
            );
            expect(granted).toEqual(expect.arrayContaining(['ravenmaster', 'Admin', 'player4']));
        });

        it('should only send to everyone for an active art', async function () {
            const art = await this.addArt({ draft: true });

            await expect(this.service.grantToEveryone(art._id, {}, this.admin)).rejects.toThrow(
                'Only active arts can be sent'
            );
        });

        it('should announce each change to grants, for admins watching Tracking', async function () {
            const art = await this.addArt({ draft: true });
            await this.service.setArtStatus(art._id, 'active', this.admin);
            const changes = vi.fn();
            this.service.on('altArtGrantsChanged', changes);

            const [code, spare] = await this.service.generateCodes(art._id, 2, {}, this.admin);
            await this.service.redeemCode(this.raven, code);
            await this.service.redeemCode(this.raven, 'NOT-A-CODE');
            const [unused] = await db.query(
                'SELECT id::text AS id FROM alt_art_grants WHERE user_id IS NULL'
            );
            await this.service.deleteUnusedCode(unused.id);
            const { sent } = await this.sendTo(art._id, ['lady_of_lys'], {
                expiresAt: new Date(Date.now() + 1000)
            });
            await this.service.expirePendingGrants(new Date(Date.now() + 60000));
            const [redeemed] = await db.query(
                "SELECT id::text AS id FROM alt_art_grants WHERE status = 'redeemed'"
            );
            await this.service.revokeGrant(redeemed.id, 'Test', this.admin);

            expect(spare).toBeTruthy();
            expect(sent).toHaveLength(1);
            expect(changes).toHaveBeenCalledTimes(6);
        });

        it('should never send an art to a disabled account, named or sent to everyone', async function () {
            const art = await this.addArt();
            await db.query("UPDATE users SET disabled = true WHERE username = 'player2'");

            const found = await this.service.findRecipients(art._id, ['player1', 'player2']);
            const { sent } = await this.sendTo(art._id, ['player1', 'player2']);
            await this.service.grantToEveryone(art._id, {}, this.admin);
            const [disabled] = await db.query(
                `SELECT count(*)::int AS count FROM alt_art_grants g JOIN users u ON u.id = g.user_id
                WHERE u.username = 'player2'`
            );

            expect(found.disabled.map((user) => user.username)).toEqual(['player2']);
            expect(sent.map((grant) => grant.username)).toEqual(['player1']);
            expect(disabled.count).toBe(0);
        });

        it('should never send an art to an unverified account, though a code can be locked to one', async function () {
            const art = await this.addArt();
            await db.query("UPDATE users SET verified = false WHERE username = 'player2'");

            const found = await this.service.findRecipients(art._id, ['player1', 'player2']);
            const { result, sent } = await this.sendTo(art._id, ['player1', 'player2']);

            expect(found.found.map((user) => user.username)).toEqual(['player1']);
            expect(found.unverified.map((user) => user.username)).toEqual(['player2']);
            expect(sent.map((grant) => grant.username)).toEqual(['player1']);
            expect(result).toEqual({ sent: 1 });
            await expect(
                this.service.sendArt(art._id, ['player2'], {}, this.admin)
            ).rejects.toThrow('is not verified');
            await expect(
                this.service.generateCodes(art._id, 1, { lockedUsername: 'player2' }, this.admin)
            ).resolves.toHaveLength(1);
        });

        it('should store every code generated in one go, each with its own hint', async function () {
            const art = await this.addArt();

            const codes = await this.service.generateCodes(art._id, 25, {}, this.admin);
            const rows = await db.query(
                'SELECT code_hash, code_hint FROM alt_art_grants WHERE alt_art_id = $1',
                [art._id]
            );

            expect(new Set(codes).size).toBe(25);
            expect(new Set(rows.map((row) => row.code_hash)).size).toBe(25);
            expect(rows.every((row) => row.code_hint)).toBe(true);
            await expect(this.service.redeemCode(this.raven, codes[24])).resolves.toEqual(
                expect.objectContaining({ success: true })
            );
        });
    });

    describe('emails', function () {
        it('should let only one claim email a grant, and give back what the email needs', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster'], { message: 'Hello' });

            const [first, second] = await Promise.all([
                this.service.claimGrantEmail(sent[0].grantId),
                this.service.claimGrantEmail(sent[0].grantId)
            ]);
            const claimed = first ?? second;

            expect([first, second].filter(Boolean)).toHaveLength(1);
            expect(claimed).toEqual(
                expect.objectContaining({
                    grantId: sent[0].grantId,
                    username: 'ravenmaster',
                    email: 'ravenmaster@example.com',
                    message: 'Hello',
                    cardName: 'Jon Snow',
                    occasion: 'Winter Tour 2025'
                })
            );
            expect(await this.service.getWaitingEmailGrantIds()).toEqual([]);
        });

        it('should list waiting emails by art, leaving out sent, redeemed and unverified ones', async function () {
            const art = await this.addArt();
            const other = await this.addArt({ cardCode: '01008' });
            const { sent } = await this.sendTo(art._id, ['ravenmaster', 'lady_of_lys', 'Admin']);
            const { sent: otherSent } = await this.sendTo(other._id, ['ravenmaster']);
            const idOf = (username) => sent.find((grant) => grant.username === username).grantId;

            await this.service.markEmailSent(idOf('ravenmaster'));
            await this.service.redeemGrant(this.lady, idOf('lady_of_lys'));

            expect(await this.service.getWaitingEmailGrantIds(art._id)).toEqual([idOf('Admin')]);
            expect(await this.service.getWaitingEmailGrantIds()).toEqual([
                idOf('Admin'),
                otherSent[0].grantId
            ]);

            await db.query("UPDATE users SET verified = false WHERE username = 'Admin'");
            expect(await this.service.getWaitingEmailGrantIds(art._id)).toEqual([]);
            expect(await this.service.claimGrantEmail(idOf('Admin'))).toBeUndefined();
        });

        it('should offer a failed email again at once, and a stalled claim after 15 minutes', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster', 'lady_of_lys']);
            const [failed, stalled] = sent.map((grant) => grant.grantId);

            await this.service.claimGrantEmail(failed);
            await this.service.claimGrantEmail(stalled);
            await this.service.markEmailFailed(failed);

            expect(await this.service.getWaitingEmailGrantIds()).toEqual([failed]);

            await db.query(
                "UPDATE alt_art_grants SET email_claimed_at = now() - interval '14 minutes' WHERE id = $1",
                [stalled]
            );
            expect(await this.service.claimGrantEmail(stalled)).toBeUndefined();

            await db.query(
                "UPDATE alt_art_grants SET email_claimed_at = now() - interval '16 minutes' WHERE id = $1",
                [stalled]
            );
            expect(await this.service.claimGrantEmail(stalled)).toEqual(
                expect.objectContaining({ grantId: stalled })
            );
        });

        it('should not email a grant that has expired', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster'], {
                expiresAt: new Date(Date.now() + 1000)
            });

            await db.query(
                "UPDATE alt_art_grants SET expires_at = now() - interval '1 minute' WHERE id = $1",
                [sent[0].grantId]
            );

            expect(await this.service.getWaitingEmailGrantIds()).toEqual([]);
            expect(await this.service.claimGrantEmail(sent[0].grantId)).toBeUndefined();
        });
    });

    describe('messages', function () {
        it('should show the message with a waiting grant and with a redeemed code', async function () {
            const art = await this.addArt();
            await this.sendTo(art._id, ['ravenmaster'], { message: 'For the finalists' });
            const [code] = await this.service.generateCodes(
                art._id,
                1,
                { message: 'From the stream' },
                this.admin
            );

            const { pending } = await this.service.getCollection(this.raven);
            const redeemed = await this.service.redeemCode(this.lady, code);

            expect(pending[0].message).toBe('For the finalists');
            expect(redeemed.grant.message).toBe('From the stream');
        });
    });

    describe('sending to accounts', function () {
        it('should leave out names with no account, or whose account already has the art', async function () {
            const art = await this.addArt();
            await this.sendTo(art._id, ['RavenMaster'], {}, this.admin);

            const result = await this.sendTo(
                art._id,
                ['ravenmaster', 'lady_of_lys', 'nobody', '', 'Lady_of_Lys'],
                { note: 'Top 8', message: 'Thank you for playing' },
                this.admin
            );

            expect(result.sent.map((user) => user.username)).toEqual(['lady_of_lys']);
            expect(result.result).toEqual({ sent: 1 });
            const [grant] = await db.query(
                'SELECT note, message FROM alt_art_grants WHERE id = $1',
                [result.sent[0].grantId]
            );
            expect(grant).toEqual({ note: 'Top 8', message: 'Thank you for playing' });
        });

        it('should list waiting direct grants for the player, but not codes locked to them', async function () {
            const art = await this.addArt();
            await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);
            const other = await this.addArt({ cardCode: '01008' });
            await this.service.generateCodes(
                other._id,
                1,
                { lockedUsername: 'ravenmaster' },
                this.admin
            );

            const collection = await this.service.getCollection(this.raven);

            expect(collection.pending.map((grant) => grant.cardName)).toEqual(['Jon Snow']);
            expect(await this.service.countPending(this.raven)).toBe(1);
        });
    });

    describe('redeeming', function () {
        it('should redeem a direct grant and put it in use', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);

            const result = await this.service.redeemGrant(this.raven, sent[0].grantId);

            expect(result.success).toBe(true);
            expect(result.grant).toEqual(
                expect.objectContaining({ status: 'redeemed', inUse: true })
            );
            expect(await this.service.getArtsInUse(this.raven, ['01141'])).toEqual({
                '01141': art.publicId
            });
        });

        it("should not redeem another player's grant", async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);

            expect(await this.service.redeemGrant(this.lady, sent[0].grantId)).toEqual({
                success: false,
                reason: 'locked'
            });
        });

        it('should redeem a code once only, however it is typed', async function () {
            const art = await this.addArt();
            const [code] = await this.service.generateCodes(art._id, 1, {}, this.admin);

            const typed = code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o');
            expect((await this.service.redeemCode(this.raven, typed)).success).toBe(true);
            expect(await this.service.redeemCode(this.lady, code)).toEqual({
                success: false,
                reason: 'locked'
            });
        });

        it('should let only one of two players redeem a code at the same time', async function () {
            const art = await this.addArt();
            const [code] = await this.service.generateCodes(art._id, 1, {}, this.admin);

            const results = await Promise.all([
                this.service.redeemCode(this.raven, code),
                this.service.redeemCode(this.lady, code)
            ]);

            expect(results.filter((result) => result.success)).toHaveLength(1);
        });

        it('should only let the locked account redeem a locked code', async function () {
            const art = await this.addArt();
            const [code] = await this.service.generateCodes(
                art._id,
                1,
                { lockedUsername: 'lady_of_lys' },
                this.admin
            );

            expect((await this.service.redeemCode(this.raven, code)).reason).toBe('locked');
            expect((await this.service.redeemCode(this.lady, code)).success).toBe(true);
        });

        it('should refuse malformed, unknown, expired and revoked codes', async function () {
            const art = await this.addArt();
            const [expired, revoked] = await this.service.generateCodes(
                art._id,
                2,
                { expiresAt: new Date(Date.now() + 60000) },
                this.admin
            );
            await db.query(
                "UPDATE alt_art_grants SET expires_at = now() - interval '1 minute' WHERE code_hint = $1",
                [expired.slice(-4)]
            );
            const [row] = await db.query('SELECT id FROM alt_art_grants WHERE code_hint = $1', [
                revoked.slice(-4)
            ]);
            await this.service.revokeGrant(row.id, 'Leaked', this.admin);

            expect((await this.service.redeemCode(this.raven, 'not a code')).reason).toBe(
                'malformed'
            );
            expect(
                (await this.service.redeemCode(this.raven, '00000-00000-00000-00000')).reason
            ).toBe('not_found');
            expect((await this.service.redeemCode(this.raven, expired)).reason).toBe('expired');
            expect((await this.service.redeemCode(this.raven, revoked)).reason).toBe('revoked');
        });

        it('should leave a code unused when the player already owns the art', async function () {
            const art = await this.addArt();
            const [first, second] = await this.service.generateCodes(art._id, 2, {}, this.admin);
            await this.service.redeemCode(this.raven, first);

            expect((await this.service.redeemCode(this.raven, second)).reason).toBe(
                'already_owned'
            );
            expect((await this.service.redeemCode(this.lady, second)).success).toBe(true);
        });

        it('should redeem the direct grant instead when the player also has a code', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);
            const [code] = await this.service.generateCodes(art._id, 1, {}, this.admin);

            expect((await this.service.redeemCode(this.raven, code)).success).toBe(true);
            expect((await this.grantStatus(sent[0].grantId)).status).toBe('redeemed');
            expect((await this.service.redeemCode(this.lady, code)).success).toBe(true);
        });
    });

    describe('arts in use', function () {
        beforeEach(async function () {
            this.winter = await this.addArt();
            this.worlds = await this.addArt({ occasionText: 'Worlds 2026' });

            for (const art of [this.winter, this.worlds]) {
                const { sent } = await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);
                await this.service.redeemGrant(this.raven, sent[0].grantId);
                art.grantId = sent[0].grantId;
            }
        });

        it('should keep the first redeemed art in use, and switch on request', async function () {
            expect(await this.service.getArtsInUse(this.raven, ['01141'])).toEqual({
                '01141': this.winter.publicId
            });

            await this.service.setInUse(this.raven, '01141', this.worlds.grantId);

            expect(await this.service.getArtsInUse(this.raven, ['01141'])).toEqual({
                '01141': this.worlds.publicId
            });
        });

        it('should go back to the original', async function () {
            await this.service.setInUse(this.raven, '01141', null);

            expect(await this.service.getArtsInUse(this.raven, ['01141'])).toEqual({});
        });

        it("should not use another player's art", async function () {
            await expect(
                this.service.setInUse(this.lady, '01141', this.worlds.grantId)
            ).rejects.toThrow('You do not own that art');
        });

        it('should drop a revoked art from use, and only return the codes asked for', async function () {
            await this.service.revokeGrant(this.winter.grantId, 'Sent in error', this.admin);

            expect(await this.grantStatus(this.winter.grantId)).toEqual({
                status: 'revoked',
                in_use: false
            });
            expect(await this.service.getArtsInUse(this.raven, ['01008'])).toEqual({});
        });

        it('should keep a retired art in use', async function () {
            await this.service.setArtStatus(this.winter._id, 'retired', this.admin);

            expect(await this.service.getArtsInUse(this.raven, ['01141'])).toEqual({
                '01141': this.winter.publicId
            });
        });
    });

    describe('tracking', function () {
        it('should list grants with how they were sent and filter them', async function () {
            const art = await this.addArt();
            await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);
            const [code] = await this.service.generateCodes(art._id, 2, {}, this.admin);
            await this.service.redeemCode(this.lady, code);

            const all = await this.service.getGrants(art._id);
            expect(all).toHaveLength(3);
            expect(
                (await this.service.getGrants(art._id, { status: 'unused' })).map(
                    (grant) => grant.viaCode
                )
            ).toEqual([true]);
            expect(
                (await this.service.getGrants(art._id, { status: 'waiting' })).map(
                    (grant) => grant.username
                )
            ).toEqual(['ravenmaster']);
            expect((await this.service.getGrants(art._id, { status: 'redeemed' }))[0]).toEqual(
                expect.objectContaining({
                    username: 'lady_of_lys',
                    viaCode: true,
                    codeHint: code.slice(-4),
                    sentBy: 'Admin'
                })
            );

            const [summary] = await this.service.getArts();
            expect(summary).toEqual(
                expect.objectContaining({
                    sent: 3,
                    redeemed: 1,
                    waiting: 1,
                    unusedCodes: 1,
                    revoked: 0
                })
            );
        });

        it('should filter arts by status, search them and page them', async function () {
            const draft = await this.addArt({ occasionText: 'Winter Tour 2025', draft: true });
            const active = await this.addArt({ cardCode: '01008', occasionText: 'Worlds 2026' });
            const retired = await this.addArt({ occasionText: 'Patreon thank-you' });
            await this.service.setArtStatus(retired._id, 'retired', this.admin);
            await this.sendTo(active._id, ['ravenmaster'], {}, this.admin);

            const current = { statuses: ['draft', 'active'] };
            expect((await this.service.getArts(current)).map((art) => art._id)).toEqual([
                active._id,
                draft._id
            ]);
            expect(await this.service.countArts(current)).toBe(2);
            expect(
                (await this.service.getArts({ statuses: ['retired'] })).map((art) => art._id)
            ).toEqual([retired._id]);

            expect(
                (await this.service.getArts({ search: 'wildfire' })).map((art) => art._id)
            ).toEqual([active._id]);
            expect(
                (await this.service.getArts({ search: 'PATREON' })).map((art) => art._id)
            ).toEqual([retired._id]);

            expect(
                (await this.service.getArts({}, { limit: 1, offset: 1 })).map((art) => art._id)
            ).toEqual([active._id]);
            expect((await this.service.getArts()).map((art) => art._id)).toEqual([
                retired._id,
                active._id,
                draft._id
            ]);
            expect(await this.service.getArts({}, { limit: 1, offset: 3 })).toEqual([]);

            const [withCounts] = await this.service.getArts({ id: active._id });
            expect(withCounts).toEqual(expect.objectContaining({ sent: 1, waiting: 1 }));

            expect(
                (await this.service.getArtOptions({ statuses: ['active'] })).map((art) => [
                    art._id,
                    art.occasion
                ])
            ).toEqual([[active._id, 'Worlds 2026']]);
        });

        it('should page grants, search them by username and count every match', async function () {
            const art = await this.addArt();
            await this.sendTo(art._id, ['ravenmaster', 'lady_of_lys'], {}, this.admin);
            await this.service.generateCodes(art._id, 3, {}, this.admin);

            const firstPage = await this.service.getGrants(art._id, {}, { limit: 2, offset: 0 });
            const lastPage = await this.service.getGrants(art._id, {}, { limit: 2, offset: 4 });
            expect(firstPage).toHaveLength(2);
            expect(lastPage).toHaveLength(1);
            expect(await this.service.countGrants(art._id)).toBe(5);

            expect(
                (await this.service.getGrants(art._id, { username: 'RAVEN' })).map(
                    (grant) => grant.username
                )
            ).toEqual(['ravenmaster']);
            expect(await this.service.countGrants(art._id, { username: 'raven' })).toBe(1);
            expect(await this.service.countGrants(art._id, { username: '%' })).toBe(0);
            expect(await this.service.countGrants(art._id, { username: 'of_l' })).toBe(1);
            expect(
                await this.service.countGrants(art._id, { statuses: ['waiting', 'unused'] })
            ).toBe(5);
            expect(
                await this.service.countGrants(art._id, {
                    statuses: ['waiting', 'unused'],
                    methods: ['code']
                })
            ).toBe(3);
        });

        it('should list the grants of every art, newest first, with the art they are for', async function () {
            const first = await this.addArt({ occasionText: 'Worlds 2026' });
            const second = await this.addArt({ cardCode: '01008', occasionText: 'Patreon' });
            await this.sendTo(first._id, ['ravenmaster'], {}, this.admin);
            await this.sendTo(second._id, ['lady_of_lys'], {}, this.admin);

            const grants = await this.service.getGrants(null);
            expect(grants.map((grant) => [grant.username, grant.altArtId])).toEqual([
                ['lady_of_lys', second._id],
                ['ravenmaster', first._id]
            ]);
            expect(grants[1]).toEqual(
                expect.objectContaining({
                    publicId: first.publicId,
                    cardName: first.cardName,
                    cardType: first.cardType,
                    occasion: 'Worlds 2026',
                    artStatus: 'active'
                })
            );
            expect(await this.service.countGrants(null)).toBe(2);
            expect(await this.service.getGrantTotals(null)).toEqual({
                sent: 2,
                redeemed: 0,
                waiting: 2,
                unusedCodes: 0,
                revoked: 0
            });
            expect(await this.service.getGrantTotals(first._id)).toEqual(
                expect.objectContaining({ sent: 1, waiting: 1 })
            );
            expect(await this.service.countGrants(null, { username: 'raven' })).toBe(1);
        });

        it('should need a reason to revoke, and expire waiting grants', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(
                art._id,
                ['ravenmaster'],
                { expiresAt: new Date(Date.now() + 60000) },
                this.admin
            );

            await expect(
                this.service.revokeGrant(sent[0].grantId, ' ', this.admin)
            ).rejects.toThrow('A reason is needed to revoke an art');

            expect(await this.service.expirePendingGrants(new Date(Date.now() + 120000))).toBe(1);
            expect((await this.grantStatus(sent[0].grantId)).status).toBe('expired');
        });

        it('should tell the player when their art is revoked', async function () {
            const art = await this.addArt();
            const { sent } = await this.sendTo(art._id, ['ravenmaster'], {}, this.admin);
            const changed = vi.fn();
            this.service.on('altArtsChanged', changed);

            await this.service.revokeGrant(sent[0].grantId, 'Sent by mistake', this.admin);

            expect(changed).toHaveBeenCalledWith(['ravenmaster']);
        });

        it('should delete unused codes only', async function () {
            const art = await this.addArt();
            await this.service.generateCodes(art._id, 1, {}, this.admin);
            await this.service.generateCodes(
                art._id,
                1,
                { lockedUsername: 'ravenmaster' },
                this.admin
            );
            const { sent } = await this.sendTo(art._id, ['lady_of_lys'], {}, this.admin);
            const grants = await this.service.getGrants(art._id);
            const unused = grants.find((grant) => grant.viaCode && !grant.userId);
            const locked = grants.find((grant) => grant.viaCode && grant.userId);

            await this.service.deleteUnusedCode(unused._id);

            expect(await this.service.countGrants(art._id)).toBe(2);
            await expect(this.service.deleteUnusedCode(unused._id)).rejects.toThrow(
                'Only unused codes can be deleted'
            );
            await expect(this.service.deleteUnusedCode(locked._id)).rejects.toThrow(
                'Only unused codes can be deleted'
            );
            await expect(this.service.deleteUnusedCode(sent[0].grantId)).rejects.toThrow(
                'Only unused codes can be deleted'
            );
        });
    });
});
