import EventEmitter from 'events';
import { formatDeckAsFullCards } from '../../deck-helper/formatDeckAsFullCards.js';
import { validateDeck } from '../../deck-helper/index.js';
import defaultDb from '../db/index.js';
import logger from '../log.js';
import { FinishedGameSql } from './UserStatsService.js';
import { idColumn } from '../db/ids.js';
import { applyThronesDbTags, getTagsForDecks } from './DeckTagService.js';
import {
    MaxFilterValueLength,
    escapeLike,
    getOrder,
    getPaging,
    getRequestedFilters
} from './listQuery.js';

export const Factions = [
    { name: 'House Baratheon', value: 'baratheon' },
    { name: 'House Greyjoy', value: 'greyjoy' },
    { name: 'House Lannister', value: 'lannister' },
    { name: 'House Martell', value: 'martell' },
    { name: "The Night's Watch", value: 'thenightswatch' },
    { name: 'House Stark', value: 'stark' },
    { name: 'House Targaryen', value: 'targaryen' },
    { name: 'House Tyrell', value: 'tyrell' }
];

const FilterableFields = ['name', 'faction.name', 'agenda.label', 'tags'];
const SortColumns = {
    name: 'd.name',
    lastUpdated: 'd.last_updated',
    isFavourite: 'd.is_favourite'
};
const MaxPageSize = 50;
const MaxCardCount = 99;

const SelectDeck = `
    SELECT d.id, u.username, d.name, d.format, d.variant, d.faction_code, d.agenda_code, d.event_id,
        d.is_favourite, d.last_updated, d.standalone_deck_id, d.thronesdb_uuid,
        COALESCE((
            SELECT json_agg(json_build_object('section', c.section, 'code', c.card_code, 'count', c.count)
                ORDER BY c.section, c.position)
            FROM deck_cards c WHERE c.deck_id = d.id
        ), '[]') AS cards
    FROM decks d
    LEFT JOIN users u ON u.id = d.user_id`;

function factionFromCode(code) {
    return Factions.find((faction) => faction.value === code) || { name: code, value: code };
}

export function cardCode(card) {
    if (typeof card === 'string') {
        return card;
    }

    return (
        card?.cardcode ??
        card?.code ??
        (typeof card?.card === 'string' ? card.card : card?.card?.code)
    );
}

export function deckCardRows(deck) {
    const rows = [];
    const add = (section, cards, withCounts) => {
        let position = 0;

        for (const card of cards || []) {
            const code = cardCode(card);
            const count = withCounts ? Number(card?.count) : 1;

            if (code && Number.isInteger(count) && count > 0 && count <= MaxCardCount) {
                rows.push({ section, position: position++, card_code: code, count });
            }
        }
    };

    add('plot', deck.plotCards, true);
    add('draw', deck.drawCards, true);
    add('banner', deck.bannerCards, false);
    add('pool', deck.pool, true);

    return rows;
}

function rowToDeck(row) {
    const sections = { plot: [], draw: [], banner: [], pool: [] };
    for (const card of row.cards) {
        sections[card.section].push(card);
    }

    const deck = {
        _id: String(row.id),
        name: row.name,
        format: row.format,
        variant: row.variant,
        faction: factionFromCode(row.faction_code),
        agenda: row.agenda_code || undefined,
        bannerCards: sections.banner.map((card) => card.code),
        plotCards: sections.plot.map((card) => ({ cardcode: card.code, count: card.count })),
        drawCards: sections.draw.map((card) => ({ cardcode: card.code, count: card.count })),
        isFavourite: row.is_favourite,
        lastUpdated: row.last_updated
    };

    if (row.username) {
        deck.username = row.username;
    }

    if (row.standalone_deck_id) {
        deck.standaloneDeckId = row.standalone_deck_id;
    }

    if (row.event_id) {
        deck.eventId = String(row.event_id);
    }

    if (row.thronesdb_uuid) {
        deck.thronesDbUuid = row.thronesdb_uuid;
    }

    if (sections.pool.length > 0) {
        deck.pool = sections.pool.map((card) => ({ cardcode: card.code, count: card.count }));
    }

    return deck;
}

function getQueryOptions(options, params) {
    const conditions = [];

    for (const { id, values } of getRequestedFilters(options, FilterableFields)) {
        if (id === 'name') {
            params.push(values.map((val) => `%${escapeLike(val)}%`));
            conditions.push(`d.name ILIKE ANY ($${params.length}::text[])`);
        } else if (id === 'faction.name') {
            const codes = Factions.filter((faction) =>
                values.some((val) =>
                    faction.name
                        .toLowerCase()
                        .includes(String(val).substring(0, MaxFilterValueLength).toLowerCase())
                )
            ).map((faction) => faction.value);

            params.push(codes);
            conditions.push(`d.faction_code = ANY ($${params.length}::text[])`);
        } else if (id === 'tags') {
            const tagIds = [...new Set(values.map(String).filter((val) => /^\d{1,18}$/.test(val)))];
            if (tagIds.length === 0) {
                continue;
            }

            params.push(tagIds);
            conditions.push(
                `d.id IN (SELECT deck_id FROM deck_tags WHERE tag_id = ANY ($${params.length}::bigint[])
                    GROUP BY deck_id HAVING count(*) = cardinality($${params.length}::bigint[]))`
            );
        } else {
            params.push(values.map((val) => `%${escapeLike(val)}%`));
            conditions.push(
                `EXISTS (SELECT 1 FROM cards c WHERE c.code = d.agenda_code AND c.data->>'label' ILIKE ANY ($${params.length}::text[]))`
            );
        }
    }

    const order = getOrder(options, SortColumns, 'd.last_updated DESC');
    const { page, pageSize } = getPaging(options, MaxPageSize);

    return { conditions, order, page, pageSize };
}

function eventIdExpression(index, eventId) {
    return `(SELECT id FROM events WHERE ${idColumn(eventId)} = $${index})`;
}

export function deckCardCodes(deck) {
    const codeOf = (card) => (typeof card === 'object' ? card?.code : card);
    const countedCodes = (cardCounts = []) =>
        cardCounts.map((cardCount) => codeOf(cardCount.cardcode ?? cardCount.card));

    return [
        codeOf(deck.agenda),
        ...(deck.bannerCards ?? []).map(codeOf),
        ...countedCodes(deck.drawCards),
        ...countedCodes(deck.plotCards)
    ].filter((code) => !!code);
}

class DeckService extends EventEmitter {
    constructor(cardService, eventService, db = defaultDb) {
        super();
        this.cardService = cardService;
        this.eventService = eventService;
        this.db = db;
    }

    async init() {
        await this.loadCardData();
    }

    async loadCardData() {
        const [packs, cards] = await Promise.all([
            this.cardService.getAllPacks(),
            this.cardService.getAllCards()
        ]);
        this.packs = packs;
        this.cards = cards;
        this.unknownCardCodes = new Set();
    }

    hasCardData() {
        return !!this.cards && !!this.packs;
    }

    // Card data is imported separately from deploys, so it can be newer than this cache.
    async ensureCardData(deck) {
        const isMissing = (code) => !this.cards[code] && !this.unknownCardCodes.has(code);
        if (this.hasCardData() && !deckCardCodes(deck).some(isMissing)) {
            return;
        }

        const unknownCardCodes = this.unknownCardCodes ?? new Set();
        await this.loadCardData();
        this.unknownCardCodes = unknownCardCodes;
        for (const code of deckCardCodes(deck).filter((code) => !this.cards[code])) {
            this.unknownCardCodes.add(code);
        }
        this.emit('cardDataReloaded');
    }

    processDeck = async (deck, options = {}) => {
        deck.locked = !!deck.eventId;
        deck.status = {};

        let { eventId, format, variant, legality } = options;
        let event = null;
        if (eventId && eventId !== 'none') {
            event = await this.eventService.getEventById(eventId);
            if (event) {
                format = event.format;
                variant = event.variant;
                legality = event.legality;
            }
        }

        const legalityObj = await this.cardService.processLegality(
            format,
            variant,
            legality,
            event
        );
        // Only validate if all required parameters were provided
        // Note: Sometimes, deck validation is not needed, such as fetching deck id for deck update
        if (format && variant && legalityObj) {
            await this.ensureCardData(deck);
            const fullDeck = formatDeckAsFullCards(deck, { cards: this.cards });
            deck.status = validateDeck(fullDeck, {
                packs: this.packs,
                format,
                variant,
                legality: legalityObj
            });
        }

        return deck;
    };

    async findDeck(where, params) {
        const rows = await this.db.query(`${SelectDeck} WHERE ${where} LIMIT 1`, params);

        return rows[0] ? rowToDeck(rows[0]) : null;
    }

    async getById(id, options = {}) {
        try {
            const deck = await this.findDeck(`d.${idColumn(id)} = $1`, [String(id)]);
            if (!deck) {
                return null;
            }

            deck.locked = !!deck.eventId;

            return await this.processDeck(deck, options);
        } catch (err) {
            logger.error('Unable to fetch deck %s', err);
            throw new Error('Unable to fetch deck ' + id);
        }
    }

    async getByName(name) {
        const deck = await this.findDeck('d.name = $1 ORDER BY d.id', [name]);
        if (!deck) {
            throw new Error('Unable to fetch deck ' + name);
        }

        deck.locked = !!deck.eventId;

        return deck;
    }

    async getByStandaloneId(id) {
        try {
            return await this.findDeck('d.standalone_deck_id = $1', [String(id)]);
        } catch (err) {
            logger.error('Unable to fetch standalone deck %s', err);
            throw new Error('Unable to fetch standalone deck ' + id);
        }
    }

    async findDecks(baseCondition, baseParams, options, { withOwnerDetails = false } = {}) {
        const params = [...baseParams];
        const { conditions, order, page, pageSize } = getQueryOptions(options, params);
        const where = [baseCondition, ...conditions].join(' AND ');

        const [{ count }] = await this.db.query(
            `SELECT count(*) AS count FROM decks d LEFT JOIN users u ON u.id = d.user_id WHERE ${where}`,
            params
        );

        if (count === 0) {
            return { success: true, data: [], totalCount: 0, page, pageSize };
        }

        const rows = await this.db.query(
            `${SelectDeck} WHERE ${where} ORDER BY ${order}, d.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
            params
        );

        const deckIds = rows.map((row) => row.id);
        const records = withOwnerDetails ? await this.getRecords(deckIds) : new Map();
        const tags = withOwnerDetails ? await getTagsForDecks(this.db, deckIds) : new Map();

        const data = [];
        for (const row of rows) {
            const deck = rowToDeck(row);
            if (records.has(row.id)) {
                deck.record = records.get(row.id);
            }

            if (tags.has(row.id)) {
                deck.tags = tags.get(row.id);
            }

            data.push(await this.processDeck(deck, options));
        }

        return { totalCount: count, page, pageSize, success: true, data };
    }

    // Each deck's record from its owner's games, counted the same way as the stats page
    async getRecords(deckIds) {
        const rows = await this.db.query(
            `SELECT gp.deck_id, count(*) AS games, count(*) FILTER (WHERE gp.name = ANY(g.winners)) AS wins
            FROM game_players gp
            JOIN games g ON g.id = gp.game_id
            JOIN decks d ON d.id = gp.deck_id AND d.user_id = gp.user_id
            WHERE gp.deck_id = ANY($1) AND ${FinishedGameSql}
            GROUP BY gp.deck_id`,
            [deckIds]
        );

        return new Map(rows.map((row) => [row.deck_id, { games: row.games, wins: row.wins }]));
    }

    findByUserName(username, options = {}) {
        return this.findDecks('lower(u.username) = lower($1)', [username], options, {
            withOwnerDetails: true
        });
    }

    getStandaloneDecks(options = {}) {
        return this.findDecks('d.standalone_deck_id IS NOT NULL', [], options);
    }

    removeEventIdAndUnlockDecks(eventId) {
        return this.db.query(
            `UPDATE decks SET event_id = NULL WHERE event_id = ${eventIdExpression(1, eventId)}`,
            [String(eventId)]
        );
    }

    async insertDeck(properties) {
        try {
            return await this.db.transaction(async (tx) => {
                const [{ id }] = await tx.query(
                    `INSERT INTO decks (user_id, standalone_deck_id, name, format, variant, faction_code, agenda_code,
                        event_id, last_updated, thronesdb_uuid)
                    VALUES ((SELECT id FROM users WHERE lower(username) = lower($1)), $2, $3, $4, $5, $6, $7,
                        ${eventIdExpression(8, properties.eventId)}, $9, $10)
                    RETURNING id`,
                    [
                        properties.username ?? null,
                        properties.standaloneDeckId ?? null,
                        properties.name,
                        properties.format ?? null,
                        properties.variant ?? null,
                        properties.faction?.value ?? properties.faction,
                        cardCode(properties.agenda) ?? null,
                        properties.eventId ? String(properties.eventId) : null,
                        properties.lastUpdated || new Date(),
                        properties.thronesDbUuid ?? null
                    ]
                );

                await this.replaceCards(tx, id, properties);

                if (properties.thronesDbTags !== undefined) {
                    await applyThronesDbTags(tx, id, properties.thronesDbTags);
                }

                return rowToDeck((await tx.query(`${SelectDeck} WHERE d.id = $1`, [id]))[0]);
            });
        } catch (err) {
            if (err.constraint === 'decks_user_id_event_id_key') {
                throw new Error(
                    `User ${properties.username} already has a deck configured for event ${properties.eventId}`
                );
            }

            throw err;
        }
    }

    async replaceCards(tx, deckId, deck) {
        await tx.query('DELETE FROM deck_cards WHERE deck_id = $1', [deckId]);
        await tx.query(
            `INSERT INTO deck_cards (deck_id, section, position, card_code, count)
            SELECT $1, c.section, c.position, c.card_code, c.count
            FROM jsonb_to_recordset($2::jsonb) AS c(section text, position integer, card_code text, count integer)`,
            [deckId, JSON.stringify(deckCardRows(deck))]
        );
    }

    async create(deck) {
        if (deck.eventId) {
            if (await this.userAlreadyHasDeckForEvent(deck.username, deck.eventId)) {
                throw new Error(
                    `User ${deck.username} already has a deck configured for event ${deck.eventId}`
                );
            }
        }

        return this.insertDeck({
            ...deck,
            standaloneDeckId: undefined,
            thronesDbUuid: undefined,
            thronesDbTags: undefined,
            lastUpdated: new Date()
        });
    }

    createStandalone(deck) {
        return this.insertDeck({
            ...deck,
            username: undefined,
            eventId: undefined,
            thronesDbUuid: undefined,
            thronesDbTags: undefined
        });
    }

    async update(deck) {
        let previousVersion = await this.getById(deck.id);
        if (previousVersion.locked) {
            throw new Error('Locked decks can not be updated');
        }

        if (deck.eventId) {
            if (await this.userAlreadyHasDeckForEvent(previousVersion.username, deck.eventId)) {
                throw new Error(
                    `User ${previousVersion.username} already has a deck configured for event ${deck.eventId}`
                );
            }
        }

        return this.db.transaction(async (tx) => {
            await tx.query(
                `UPDATE decks SET name = $1, format = $2, variant = $3, faction_code = $4, agenda_code = $5,
                    event_id = ${eventIdExpression(6, deck.eventId)},
                    is_favourite = COALESCE($7, is_favourite), last_updated = now()
                WHERE id = $8`,
                [
                    deck.name,
                    deck.format ?? null,
                    deck.variant ?? null,
                    deck.faction?.value ?? deck.faction,
                    cardCode(deck.agenda) ?? null,
                    deck.eventId ? String(deck.eventId) : null,
                    deck.isFavourite === undefined ? null : !!deck.isFavourite,
                    previousVersion._id
                ]
            );

            await this.replaceCards(tx, previousVersion._id, deck);
        });
    }

    async getCards(codes) {
        await this.ensureCardData({ drawCards: codes.map((cardcode) => ({ cardcode })) });

        return this.cards;
    }

    async getThronesDbUuids(username) {
        const rows = await this.db.query(
            `SELECT d.thronesdb_uuid FROM decks d JOIN users u ON u.id = d.user_id
            WHERE lower(u.username) = lower($1) AND d.thronesdb_uuid IS NOT NULL`,
            [username]
        );

        return new Set(rows.map((row) => row.thronesdb_uuid));
    }

    async findThronesDbDeck(username, thronesDbUuid) {
        const rows = await this.db.query(
            `SELECT d.id, d.event_id FROM decks d JOIN users u ON u.id = d.user_id
            WHERE lower(u.username) = lower($1) AND d.thronesdb_uuid = $2`,
            [username, thronesDbUuid]
        );

        return rows[0];
    }

    async importThronesDbDeck(username, deck) {
        if (await this.findThronesDbDeck(username, deck.thronesDbUuid)) {
            return 'skipped';
        }

        try {
            await this.insertDeck({ ...deck, username, standaloneDeckId: undefined });
        } catch (err) {
            if (err.constraint === 'decks_user_id_thronesdb_uuid_key') {
                return 'skipped';
            }

            throw err;
        }

        return 'created';
    }

    async syncThronesDbDeck(username, deck) {
        const existing = await this.findThronesDbDeck(username, deck.thronesDbUuid);
        if (!existing) {
            return 'skipped';
        }

        if (existing.event_id) {
            return 'locked';
        }

        await this.db.transaction(async (tx) => {
            await tx.query(
                `UPDATE decks SET name = $1, faction_code = $2, agenda_code = $3, last_updated = $4
                WHERE id = $5`,
                [deck.name, deck.faction, deck.agenda ?? null, deck.lastUpdated, existing.id]
            );

            await this.replaceCards(tx, existing.id, deck);
            await applyThronesDbTags(tx, existing.id, deck.thronesDbTags);
        });

        return 'updated';
    }

    async delete(id) {
        let previousVersion = await this.getById(id);
        if (previousVersion.locked) {
            throw new Error('Can not delete a locked deck');
        }

        return this.db.query('DELETE FROM decks WHERE id = $1', [previousVersion._id]);
    }

    async userAlreadyHasDeckForEvent(username, eventId) {
        return !!(await this.getDeckForEvent(username, eventId));
    }

    async getDeckForEvent(username, eventId) {
        try {
            const deck = await this.findDeck(
                `lower(u.username) = lower($1) AND d.event_id = ${eventIdExpression(2, eventId)}`,
                [username, String(eventId)]
            );

            if (!deck) {
                return null;
            }

            deck.locked = true;

            return await this.processDeck(deck, { eventId });
        } catch (err) {
            throw new Error(`Unable to fetch deck with parameters ${username} and ${eventId}`);
        }
    }

    async useDeckForEvent(deckId, eventId) {
        const deck = await this.getById(deckId);

        if (await this.userAlreadyHasDeckForEvent(deck.username, eventId)) {
            throw new Error(
                `User ${deck.username} already has a deck configured for event ${eventId}`
            );
        }

        return this.db.query(
            `UPDATE decks SET event_id = ${eventIdExpression(1, eventId)} WHERE id = $2`,
            [String(eventId), deck._id]
        );
    }
}

export default DeckService;
