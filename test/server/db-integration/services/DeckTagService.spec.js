import db, { resetDatabase } from '../helpers/database.js';
import CardService from '../../../../server/services/CardService.js';
import DeckService from '../../../../server/services/DeckService.js';
import DeckTagService, {
    MaxTagsPerDeck,
    MaxTagsPerUser
} from '../../../../server/services/DeckTagService.js';
import EventService from '../../../../server/services/EventService.js';
import UserService from '../../../../server/services/UserService.js';

const cards = [
    { code: '01001', name: 'A Clash of Kings', label: 'A Clash of Kings', type: 'plot' },
    { code: '01027', name: 'Fealty', label: 'Fealty', type: 'agenda' },
    { code: '01028', name: 'Littlefinger', label: 'Littlefinger', type: 'character' }
];

const Uuid = 'a6e3b2a0-0000-4000-8000-000000000001';

function newDeck(overrides = {}) {
    return {
        username: 'Stark',
        name: 'Winter is Coming',
        faction: 'stark',
        agenda: '01027',
        bannerCards: [],
        plotCards: [{ cardcode: '01001', count: 1 }],
        drawCards: [{ cardcode: '01028', count: 3 }],
        ...overrides
    };
}

function importedDeck(overrides = {}) {
    return newDeck({
        username: undefined,
        format: 'joust',
        variant: 'standard',
        thronesDbUuid: Uuid,
        thronesDbTags: 'stark',
        lastUpdated: new Date('2026-11-01T10:00:00Z'),
        ...overrides
    });
}

const tagNames = (tags) => tags.map((tag) => tag.name);

describe('DeckTagService', function () {
    beforeEach(async function () {
        await resetDatabase();

        this.userService = new UserService({ getValue: () => 'test-secret' });
        this.cardService = new CardService();
        this.deckService = new DeckService(this.cardService, new EventService());
        this.tagService = new DeckTagService();

        await this.cardService.replaceCards(cards);
        await this.deckService.init();

        for (const [username, email] of [
            ['Stark', 'ned@winterfell.example'],
            ['Lannister', 'tywin@casterly.example']
        ]) {
            await this.userService.addUser({ username, email, password: 'hash', verified: true });
        }

        this.deckId = (await this.deckService.create(newDeck()))._id;
        this.otherDeckId = (await this.deckService.create(newDeck({ name: 'The North' })))._id;
        this.lannisterDeckId = (
            await this.deckService.create(newDeck({ username: 'Lannister', name: 'Gold' }))
        )._id;
    });

    describe('adding tags', function () {
        it('creates a tag and puts it on the deck', async function () {
            const tags = await this.tagService.addTagToDeck('Stark', this.deckId, ' Aggro ');

            expect(tags).toEqual([{ id: expect.any(Number), name: 'Aggro', colour: 'red' }]);
            expect(await this.tagService.getTagsForUser('Stark')).toEqual(tags);
        });

        it('reuses a tag with the same name in any case', async function () {
            const [tag] = await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');
            const tags = await this.tagService.addTagToDeck('Stark', this.otherDeckId, 'aggro');

            expect(tags).toEqual([tag]);
            expect(await this.tagService.getTagsForUser('Stark')).toHaveLength(1);
        });

        it('gives new tags the next colour in turn, or the one asked for', async function () {
            await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');
            await this.tagService.addTagToDeck('Stark', this.deckId, 'Control');
            const tags = await this.tagService.addTagToDeck('Stark', this.deckId, 'Melee', 'teal');

            expect(tags.map((tag) => tag.colour)).toEqual(['red', 'orange', 'teal']);
        });

        it('keeps each player’s tags apart', async function () {
            await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');
            await this.tagService.addTagToDeck('Lannister', this.lannisterDeckId, 'Aggro');

            expect(await this.tagService.getTagsForUser('Stark')).toHaveLength(1);
            expect(await this.tagService.getTagsForUser('Lannister')).toHaveLength(1);
        });

        it('refuses to tag another player’s deck', async function () {
            await expect(
                this.tagService.addTagToDeck('Lannister', this.deckId, 'Mine')
            ).rejects.toMatchObject({ status: 404 });
            expect(await this.tagService.getTagsForDeck(this.deckId)).toEqual([]);
        });

        it('refuses names that are empty or too long, and unknown colours', async function () {
            for (const [name, colour] of [
                ['   ', undefined],
                ['x'.repeat(25), undefined],
                ['Aggro', 'gold']
            ]) {
                await expect(
                    this.tagService.addTagToDeck('Stark', this.deckId, name, colour)
                ).rejects.toMatchObject({ status: 400 });
            }

            expect(
                await this.tagService.addTagToDeck('Stark', this.deckId, 'x'.repeat(24))
            ).toHaveLength(1);
        });

        it('allows at most the limit of tags on a deck', async function () {
            for (let i = 0; i < MaxTagsPerDeck; i++) {
                await this.tagService.addTagToDeck('Stark', this.deckId, `Tag ${i}`);
            }

            await expect(
                this.tagService.addTagToDeck('Stark', this.deckId, 'One more')
            ).rejects.toThrow(`at most ${MaxTagsPerDeck} tags`);
            expect(await this.tagService.addTagToDeck('Stark', this.deckId, 'tag 0')).toHaveLength(
                MaxTagsPerDeck
            );
        });

        it('allows at most the limit of tags for a player', async function () {
            const [{ id: userId }] = await db.query(
                "SELECT id FROM users WHERE username = 'Stark'"
            );
            await db.query(
                `INSERT INTO tags (user_id, name, colour)
                SELECT $1, 'Tag ' || n, 'red' FROM generate_series(1, $2) n`,
                [userId, MaxTagsPerUser]
            );
            await db.query('INSERT INTO deck_tags (deck_id, tag_id) SELECT $1, id FROM tags', [
                this.otherDeckId
            ]);

            await expect(
                this.tagService.addTagToDeck('Stark', this.deckId, 'One more')
            ).rejects.toThrow(`at most ${MaxTagsPerUser} tags`);
            expect(await this.tagService.addTagToDeck('Stark', this.deckId, 'Tag 1')).toHaveLength(
                1
            );
        });
    });

    describe('removing tags', function () {
        it('takes the tag off the deck and deletes it once no deck has it', async function () {
            const [tag] = await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');
            await this.tagService.addTagToDeck('Stark', this.otherDeckId, 'Aggro');

            expect(await this.tagService.removeTagFromDeck('Stark', this.deckId, tag.id)).toEqual(
                []
            );
            expect(await this.tagService.getTagsForUser('Stark')).toEqual([tag]);

            await this.tagService.removeTagFromDeck('Stark', this.otherDeckId, tag.id);
            expect(await db.query('SELECT id FROM tags')).toEqual([]);
        });

        it('refuses to untag another player’s deck', async function () {
            const [tag] = await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');

            await expect(
                this.tagService.removeTagFromDeck('Lannister', this.deckId, tag.id)
            ).rejects.toMatchObject({ status: 404 });
            expect(await this.tagService.getTagsForDeck(this.deckId)).toEqual([tag]);
        });

        it('deletes tags left unused when their decks are deleted', async function () {
            await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');
            await this.tagService.addTagToDeck('Lannister', this.lannisterDeckId, 'Aggro');

            await this.deckService.delete(this.deckId);
            await this.tagService.deleteUnusedTags('Stark');

            expect(await this.tagService.getTagsForUser('Stark')).toEqual([]);
            expect(await this.tagService.getTagsForUser('Lannister')).toHaveLength(1);
        });
    });

    describe('colours', function () {
        it('recolours a player’s own tag only', async function () {
            const [tag] = await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');

            expect(await this.tagService.setTagColour('Lannister', tag.id, 'blue')).toBeUndefined();
            expect(await this.tagService.setTagColour('Stark', tag.id, 'blue')).toEqual({
                ...tag,
                colour: 'blue'
            });
            await expect(this.tagService.setTagColour('Stark', tag.id, 'gold')).rejects.toThrow(
                'not a tag colour'
            );
        });
    });

    describe('deck lists', function () {
        it('lists each deck with its tags, and shows decks with every chosen tag', async function () {
            const [aggro] = await this.tagService.addTagToDeck('Stark', this.deckId, 'Aggro');
            const [, melee] = await this.tagService.addTagToDeck('Stark', this.deckId, 'Melee');
            await this.tagService.addTagToDeck('Stark', this.otherDeckId, 'Melee');

            const { data } = await this.deckService.findByUserName('Stark');
            expect(
                Object.fromEntries(data.map((deck) => [deck.name, tagNames(deck.tags)]))
            ).toEqual({ 'Winter is Coming': ['Aggro', 'Melee'], 'The North': ['Melee'] });

            const filtered = async (value) =>
                (
                    await this.deckService.findByUserName('Stark', {
                        filters: [{ id: 'tags', value }]
                    })
                ).data.map((deck) => deck.name);

            expect(await filtered(String(aggro.id))).toEqual(['Winter is Coming']);
            expect((await filtered(String(melee.id))).sort()).toEqual([
                'The North',
                'Winter is Coming'
            ]);
            expect(await filtered([String(aggro.id), String(melee.id)])).toEqual([
                'Winter is Coming'
            ]);
            expect(await filtered([String(aggro.id), String(aggro.id), String(melee.id)])).toEqual([
                'Winter is Coming'
            ]);
            expect(await filtered(['nonsense'])).toHaveLength(2);
        });
    });

    describe('ThronesDB tags', function () {
        it('tags an imported deck with its ThronesDB tags, leaving out faction codes', async function () {
            await this.deckService.importThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'stark  Aggro joust aggro thenightswatch' })
            );

            const deck = (await this.deckService.findByUserName('Stark')).data.find(
                (d) => d.thronesDbUuid
            );
            expect(tagNames(deck.tags)).toEqual(['Aggro', 'joust']);
        });

        it('adds nothing for a deck whose only ThronesDB tag is its faction', async function () {
            await this.deckService.importThronesDbDeck('Stark', importedDeck());

            expect(await this.tagService.getTagsForUser('Stark')).toEqual([]);
        });

        it('follows ThronesDB on sync but keeps tags added here', async function () {
            await this.deckService.importThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'aggro joust' })
            );
            const [{ id: deckId }] = await db.query(
                'SELECT id FROM decks WHERE thronesdb_uuid = $1',
                [Uuid]
            );
            await this.tagService.addTagToDeck('Stark', deckId, 'Favourite');

            await this.deckService.syncThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'control favourite' })
            );
            expect(tagNames(await this.tagService.getTagsForDeck(deckId))).toEqual([
                'control',
                'Favourite'
            ]);

            await this.deckService.syncThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'stark' })
            );
            expect(tagNames(await this.tagService.getTagsForDeck(deckId))).toEqual(['Favourite']);
            expect(tagNames(await this.tagService.getTagsForUser('Stark'))).toEqual(['Favourite']);
        });

        it('keeps a ThronesDB tag the player removed off until ThronesDB drops it', async function () {
            await this.deckService.importThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'aggro joust' })
            );
            const [{ id: deckId }] = await db.query(
                'SELECT id FROM decks WHERE thronesdb_uuid = $1',
                [Uuid]
            );
            const aggro = (await this.tagService.getTagsForDeck(deckId)).find(
                (tag) => tag.name === 'aggro'
            );
            await this.tagService.removeTagFromDeck('Stark', deckId, aggro.id);
            const sync = (thronesDbTags) =>
                this.deckService.syncThronesDbDeck('Stark', importedDeck({ thronesDbTags }));

            await sync('aggro joust');
            expect(tagNames(await this.tagService.getTagsForDeck(deckId))).toEqual(['joust']);

            await sync('joust');
            await sync('aggro joust');
            expect(tagNames(await this.tagService.getTagsForDeck(deckId))).toEqual([
                'aggro',
                'joust'
            ]);
        });

        it('brings back a removed ThronesDB tag once the player adds it again', async function () {
            await this.deckService.importThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'aggro' })
            );
            const [{ id: deckId }] = await db.query(
                'SELECT id FROM decks WHERE thronesdb_uuid = $1',
                [Uuid]
            );
            const [aggro] = await this.tagService.getTagsForDeck(deckId);
            await this.tagService.removeTagFromDeck('Stark', deckId, aggro.id);
            await this.tagService.addTagToDeck('Stark', deckId, 'Aggro');

            await this.deckService.syncThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'aggro' })
            );

            expect(tagNames(await this.tagService.getTagsForDeck(deckId))).toEqual(['Aggro']);
        });

        it('only keeps off removed tags that came from ThronesDB', async function () {
            await this.deckService.importThronesDbDeck('Stark', importedDeck());
            const [{ id: deckId }] = await db.query(
                'SELECT id FROM decks WHERE thronesdb_uuid = $1',
                [Uuid]
            );
            const [aggro] = await this.tagService.addTagToDeck('Stark', deckId, 'aggro');
            await this.tagService.removeTagFromDeck('Stark', deckId, aggro.id);

            await this.deckService.syncThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: 'aggro' })
            );

            expect(tagNames(await this.tagService.getTagsForDeck(deckId))).toEqual(['aggro']);
        });

        it('leaves off ThronesDB tags past the limit for a deck', async function () {
            const names = Array.from({ length: MaxTagsPerDeck + 2 }, (_, i) => `tag${i}`);
            await this.deckService.importThronesDbDeck(
                'Stark',
                importedDeck({ thronesDbTags: names.join(' ') })
            );
            const [{ id: deckId }] = await db.query(
                'SELECT id FROM decks WHERE thronesdb_uuid = $1',
                [Uuid]
            );

            expect(await this.tagService.getTagsForDeck(deckId)).toHaveLength(MaxTagsPerDeck);
        });

        it('ignores ThronesDB tags sent with a deck created from the client', async function () {
            await this.deckService.create(newDeck({ thronesDbTags: 'aggro' }));

            expect(await this.tagService.getTagsForUser('Stark')).toEqual([]);
        });
    });
});
