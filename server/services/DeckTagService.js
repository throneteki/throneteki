import defaultDb from '../db/index.js';
import { Factions } from './DeckService.js';

// Must stay in step with tags_colour_check in the deck tags migration, and TagColours in
// client/Components/Decks/DeckTag.jsx
export const TagColours = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'];
export const MaxTagNameLength = 24;
export const MaxTagsPerDeck = 10;
export const MaxTagsPerUser = 100;

const TagColumns = 't.id, t.name, t.colour';

export class DeckTagError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

// ThronesDB saves a deck with no tags with its faction code as its only tag, which tells us nothing
export function thronesDbTagNames(tags) {
    const names = new Map();

    for (const name of String(tags ?? '').split(/\s+/)) {
        const key = name.toLowerCase();
        if (
            name &&
            name.length <= MaxTagNameLength &&
            !names.has(key) &&
            !Factions.some((faction) => faction.value === key)
        ) {
            names.set(key, name);
        }
    }

    return [...names.values()];
}

export async function getTagsForDecks(db, deckIds) {
    const tagsByDeck = new Map(deckIds.map((id) => [id, []]));
    if (deckIds.length === 0) {
        return tagsByDeck;
    }

    const rows = await db.query(
        `SELECT dt.deck_id, ${TagColumns} FROM deck_tags dt JOIN tags t ON t.id = dt.tag_id
        WHERE dt.deck_id = ANY ($1::bigint[]) ORDER BY lower(t.name)`,
        [deckIds]
    );

    for (const { deck_id: deckId, ...tag } of rows) {
        tagsByDeck.get(deckId)?.push(tag);
    }

    return tagsByDeck;
}

async function lockUserTags(tx, userId) {
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('deck_tags:' || $1, 0))", [
        String(userId)
    ]);
}

async function deleteUnusedUserTags(tx, userId) {
    await tx.query(
        `DELETE FROM tags t WHERE t.user_id = $1
        AND NOT EXISTS (SELECT 1 FROM deck_tags dt WHERE dt.tag_id = t.id)`,
        [userId]
    );
}

async function findOrCreateTag(tx, userId, name, colour) {
    const [existing] = await tx.query(
        'SELECT id FROM tags WHERE user_id = $1 AND lower(name) = lower($2)',
        [userId, name]
    );
    if (existing) {
        return existing;
    }

    const [{ count }] = await tx.query('SELECT count(*) AS count FROM tags WHERE user_id = $1', [
        userId
    ]);
    if (count >= MaxTagsPerUser) {
        return undefined;
    }

    const [tag] = await tx.query(
        'INSERT INTO tags (user_id, name, colour) VALUES ($1, $2, $3) RETURNING id',
        [userId, name, colour ?? TagColours[count % TagColours.length]]
    );

    return tag;
}

async function countDeckTags(tx, deckId) {
    const [{ count }] = await tx.query(
        'SELECT count(*) AS count FROM deck_tags WHERE deck_id = $1',
        [deckId]
    );

    return count;
}

export async function applyThronesDbTags(tx, deckId, tags) {
    const [deck] = await tx.query(
        'SELECT user_id, removed_thronesdb_tags FROM decks WHERE id = $1',
        [deckId]
    );
    if (!deck?.user_id) {
        return;
    }

    const names = thronesDbTagNames(tags);
    const keys = names.map((name) => name.toLowerCase());
    // A tag the player took off stays off until ThronesDB drops it, so it can come back after that
    const removed = deck.removed_thronesdb_tags.filter((key) => keys.includes(key));

    await lockUserTags(tx, deck.user_id);
    await tx.query('UPDATE decks SET removed_thronesdb_tags = $2 WHERE id = $1', [deckId, removed]);
    await tx.query(
        `DELETE FROM deck_tags dt USING tags t
        WHERE dt.tag_id = t.id AND dt.deck_id = $1 AND dt.from_thronesdb
        AND NOT lower(t.name) = ANY ($2::text[])`,
        [deckId, keys]
    );

    for (const name of names.filter((name) => !removed.includes(name.toLowerCase()))) {
        if ((await countDeckTags(tx, deckId)) >= MaxTagsPerDeck) {
            break;
        }

        const tag = await findOrCreateTag(tx, deck.user_id, name);
        if (tag) {
            await tx.query(
                `INSERT INTO deck_tags (deck_id, tag_id, from_thronesdb) VALUES ($1, $2, true)
                ON CONFLICT DO NOTHING`,
                [deckId, tag.id]
            );
        }
    }

    await deleteUnusedUserTags(tx, deck.user_id);
}

class DeckTagService {
    constructor(db = defaultDb) {
        this.db = db;
    }

    getTagsForUser(username) {
        return this.db.query(
            `SELECT ${TagColumns} FROM tags t JOIN users u ON u.id = t.user_id
            WHERE lower(u.username) = lower($1)
            AND EXISTS (SELECT 1 FROM deck_tags dt WHERE dt.tag_id = t.id)
            ORDER BY lower(t.name)`,
            [username]
        );
    }

    async getTagsForDeck(deckId) {
        return (await getTagsForDecks(this.db, [Number(deckId)])).get(Number(deckId));
    }

    async addTagToDeck(username, deckId, name, colour) {
        const tagName = typeof name === 'string' ? name.trim() : '';

        if (!tagName || tagName.length > MaxTagNameLength) {
            throw new DeckTagError(`Tags must be 1 to ${MaxTagNameLength} characters long`);
        }

        if (colour !== undefined && !TagColours.includes(colour)) {
            throw new DeckTagError('That is not a tag colour');
        }

        await this.db.transaction(async (tx) => {
            const userId = await this.getOwnerId(tx, username, deckId);

            await lockUserTags(tx, userId);
            await deleteUnusedUserTags(tx, userId);
            await tx.query(
                `UPDATE decks SET removed_thronesdb_tags = array_remove(removed_thronesdb_tags, lower($2))
                WHERE id = $1`,
                [deckId, tagName]
            );

            const tag = await findOrCreateTag(tx, userId, tagName, colour);
            if (!tag) {
                throw new DeckTagError(`You can have at most ${MaxTagsPerUser} tags`);
            }

            const [existing] = await tx.query(
                'SELECT 1 FROM deck_tags WHERE deck_id = $1 AND tag_id = $2',
                [deckId, tag.id]
            );
            if (existing) {
                return;
            }

            if ((await countDeckTags(tx, deckId)) >= MaxTagsPerDeck) {
                throw new DeckTagError(`A deck can have at most ${MaxTagsPerDeck} tags`);
            }

            await tx.query('INSERT INTO deck_tags (deck_id, tag_id) VALUES ($1, $2)', [
                deckId,
                tag.id
            ]);
        });

        return this.getTagsForDeck(deckId);
    }

    async removeTagFromDeck(username, deckId, tagId) {
        await this.db.transaction(async (tx) => {
            const userId = await this.getOwnerId(tx, username, deckId);

            await lockUserTags(tx, userId);
            const [removed] = await tx.query(
                `DELETE FROM deck_tags dt USING tags t
                WHERE dt.tag_id = t.id AND dt.deck_id = $1 AND dt.tag_id = $2
                RETURNING dt.from_thronesdb, t.name`,
                [deckId, tagId]
            );
            if (removed?.from_thronesdb) {
                await tx.query(
                    `UPDATE decks SET removed_thronesdb_tags = array_append(removed_thronesdb_tags, lower($2))
                    WHERE id = $1 AND NOT lower($2) = ANY (removed_thronesdb_tags)`,
                    [deckId, removed.name]
                );
            }
            await deleteUnusedUserTags(tx, userId);
        });

        return this.getTagsForDeck(deckId);
    }

    async setTagColour(username, tagId, colour) {
        if (!TagColours.includes(colour)) {
            throw new DeckTagError('That is not a tag colour');
        }

        const [tag] = await this.db.query(
            `UPDATE tags t SET colour = $3 FROM users u
            WHERE t.id = $1 AND u.id = t.user_id AND lower(u.username) = lower($2)
            RETURNING ${TagColumns}`,
            [tagId, username, colour]
        );

        return tag;
    }

    async deleteUnusedTags(username) {
        await this.db.transaction(async (tx) => {
            const [user] = await tx.query(
                'SELECT id FROM users WHERE lower(username) = lower($1)',
                [username]
            );
            if (!user) {
                return;
            }

            await lockUserTags(tx, user.id);
            await deleteUnusedUserTags(tx, user.id);
        });
    }

    async getOwnerId(tx, username, deckId) {
        const [deck] = await tx.query(
            `SELECT d.user_id FROM decks d JOIN users u ON u.id = d.user_id
            WHERE d.id = $1 AND lower(u.username) = lower($2)`,
            [deckId, username]
        );

        if (!deck) {
            throw new DeckTagError('No such deck', 404);
        }

        return deck.user_id;
    }
}

export default DeckTagService;
