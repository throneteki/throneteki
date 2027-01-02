import { clockAt } from '../../shared/clock.js';

export const fixtureUsername = 'You';
const opponentName = 'Rival';

const cardData = {
    '01001': { name: 'A Clash of Kings', type: 'plot' },
    '01003': { name: 'A Game of Thrones', type: 'plot' },
    '01004': { name: 'A Noble Cause', type: 'plot' },
    '01006': { name: 'Building Orders', type: 'plot' },
    '01007': { name: 'Calling the Banners', type: 'plot' },
    '01009': { name: 'Confiscation', type: 'plot' },
    '01010': { name: 'Counting Coppers', type: 'plot' },
    '01013': { name: 'Heads on Spikes', type: 'plot' },
    '01016': { name: 'Marching Orders', type: 'plot' },
    '01020': { name: 'Reinforcements', type: 'plot' },
    '01027': { name: 'Fealty', type: 'agenda' },
    '01200': { name: 'Banner of the Lion', type: 'agenda' },
    '01198': { name: 'Banner of the Stag', type: 'agenda' },
    '01199': { name: 'Banner of the Kraken', type: 'agenda' },
    '06018': { name: 'Alliance', type: 'agenda' },
    '05045': { name: 'The Rains of Castamere', type: 'agenda' },
    '05049': { name: "Littlefinger's Meddling", type: 'plot' },
    '05050': { name: 'Gossip and Lies', type: 'plot' },
    '01028': { name: 'Littlefinger', type: 'character', strength: 4 },
    '01029': { name: 'Varys', type: 'character', strength: 3 },
    '01031': { name: 'Wildling Horde', type: 'character', strength: 5 },
    '01084': { name: 'Cersei Lannister', type: 'character', strength: 4 },
    '01085': { name: 'Grand Maester Pycelle', type: 'character', strength: 2 },
    '01086': { name: 'Joffrey Baratheon', type: 'character', strength: 3 },
    '01087': { name: 'Ser Jaime Lannister', type: 'character', strength: 5 },
    '01088': { name: 'The Tickler', type: 'character', strength: 2 },
    '01089': { name: 'Tyrion Lannister', type: 'character', strength: 4 },
    '01090': { name: 'Tywin Lannister', type: 'character', strength: 6 },
    '01091': { name: 'Burned Men', type: 'character', strength: 2 },
    '01092': { name: 'Gold Cloaks', type: 'character', strength: 3 },
    '01093': { name: 'Lannisport Moneylender', type: 'character', strength: 2 },
    '01094': { name: 'Lannisport Merchant', type: 'character', strength: 1 },
    '01095': { name: "The Queen's Assassin", type: 'character', strength: 2 },
    '01141': { name: 'Arya Stark', type: 'character', strength: 2 },
    '01142': { name: 'Bran Stark', type: 'character', strength: 1 },
    '01143': { name: 'Catelyn Stark', type: 'character', strength: 4 },
    '01144': { name: 'Eddard Stark', type: 'character', strength: 5 },
    '01145': { name: 'Grey Wind', type: 'character', strength: 4 },
    '01146': { name: 'Robb Stark', type: 'character', strength: 5 },
    '01033': { name: 'Bodyguard', type: 'attachment' },
    '01034': { name: 'Little Bird', type: 'attachment' },
    '01036': { name: 'Noble Lineage', type: 'attachment' },
    '01096': { name: "Widow's Wail", type: 'attachment' },
    '01153': { name: 'Ice', type: 'attachment' },
    '01038': { name: 'The Iron Throne', type: 'location' },
    '01039': { name: 'The Kingsroad', type: 'location' },
    '01040': { name: 'The Roseroad', type: 'location' },
    '01097': { name: 'Casterly Rock', type: 'location' },
    '01098': { name: 'Lannisport', type: 'location' },
    '01099': { name: 'Western Fiefdom', type: 'location' },
    '01154': { name: 'Gates of Winterfell', type: 'location' },
    '01155': { name: 'The Wolfswood', type: 'location' },
    '01156': { name: 'Heart Tree Grove', type: 'location' },
    '01041': { name: 'Put to the Sword', type: 'event' },
    '01045': { name: "The Hand's Judgment", type: 'event' },
    '01100': { name: 'Hear Me Roar!', type: 'event' },
    '01157': { name: 'For the North!', type: 'event' },
    '01159': { name: 'Winter Is Coming', type: 'event' },
    '01046': { name: 'Maester Cressen', type: 'character', strength: 3 },
    '01047': { name: 'Melisandre', type: 'character', strength: 4 },
    '01048': { name: 'Robert Baratheon', type: 'character', strength: 5 },
    '01050': { name: 'Ser Davos Seaworth', type: 'character', strength: 3 },
    '01052': { name: 'Stannis Baratheon', type: 'character', strength: 5 },
    '01059': { name: 'Dragonstone Port', type: 'location' },
    '01065': { name: 'Aeron Damphair', type: 'character', strength: 3 },
    '01067': { name: 'Asha Greyjoy', type: 'character', strength: 4 },
    '01068': { name: 'Balon Greyjoy', type: 'character', strength: 5 },
    '01069': { name: "Euron Crow's Eye", type: 'character', strength: 6 },
    '01071': { name: 'Theon Greyjoy', type: 'character', strength: 3 },
    '01078': { name: 'Great Kraken', type: 'location' },
    '01103': { name: 'Areo Hotah', type: 'character', strength: 5 },
    '01104': { name: 'Arianne Martell', type: 'character', strength: 4 },
    '01105': { name: 'Doran Martell', type: 'character', strength: 4 },
    '01109': { name: 'The Red Viper', type: 'character', strength: 7 },
    '01117': { name: 'Sunspear', type: 'location' },
    '01122': { name: 'Benjen Stark', type: 'character', strength: 4 },
    '01123': { name: 'Ghost', type: 'character', strength: 3 },
    '01124': { name: 'Jon Snow', type: 'character', strength: 4 },
    '01126': { name: 'Old Bear Mormont', type: 'character', strength: 6 },
    '01136': { name: 'Castle Black', type: 'location' },
    '01137': { name: 'The Wall', type: 'location' },
    '01181': { name: 'Margaery Tyrell', type: 'character', strength: 3 },
    '01183': { name: 'Randyll Tarly', type: 'character', strength: 5 },
    '01185': { name: 'The Knight of Flowers', type: 'character', strength: 5 },
    '01180': { name: 'Maester Lomys', type: 'character', strength: 3 },
    '01192': { name: 'Highgarden', type: 'location' },
    '01206': { name: 'Master of Whispers', type: 'title' },
    '01207': { name: 'Master of Ships', type: 'title' },
    '01208': { name: 'Hand of the King', type: 'title' },
    '01209': { name: 'Master of Coin', type: 'title' },
    '01210': { name: 'Master of Laws', type: 'title' },
    '01211': { name: 'Crown Regent', type: 'title' }
};

const factionCards = {
    stark: { code: 'stark', name: 'House Stark', type: 'faction' },
    lannister: { code: 'lannister', name: 'House Lannister', type: 'faction' },
    baratheon: { code: 'baratheon', name: 'House Baratheon', type: 'faction' },
    greyjoy: { code: 'greyjoy', name: 'House Greyjoy', type: 'faction' },
    martell: { code: 'martell', name: 'House Martell', type: 'faction' },
    thenightswatch: { code: 'thenightswatch', name: "The Night's Watch", type: 'faction' },
    tyrell: { code: 'tyrell', name: 'House Tyrell', type: 'faction' }
};

const createDeck = () => {
    let next = 0;
    const uuid = (prefix) => `${prefix}-${++next}`;

    const card = (code, extra = {}) => {
        const data = cardData[code];
        const summary = {
            uuid: uuid(code),
            code,
            name: data.name,
            type: data.type,
            facedown: false,
            power: 0,
            tokens: {},
            attachments: [],
            childCards: [],
            dupes: [],
            kneeled: false,
            ...extra
        };
        if (data.strength !== undefined) {
            summary.baseStrength = data.strength;
            summary.strength = extra.strength ?? data.strength;
        }
        return summary;
    };
    const hidden = (count, prefix) =>
        Array.from({ length: count }, () => ({ uuid: uuid(prefix), facedown: true, tokens: {} }));
    const faction = (name, extra = {}) => ({ uuid: uuid(name), ...factionCards[name], ...extra });

    return { card, hidden, faction };
};

const promptState = (extra = {}) => ({
    isActivePrompt: false,
    menuTitle: 'Waiting for opponent',
    promptTitle: undefined,
    buttons: [],
    controls: [],
    ...extra
});

const player = ({ name, seatNo, faction, agenda, phase, ...rest }) => ({
    id: name,
    name,
    user: { username: name },
    seatNo,
    faction,
    agendas: agenda ? [agenda] : [],
    phase,
    firstPlayer: false,
    numDrawCards: 30,
    keywordSettings: { chooseOrder: false, chooseCards: false },
    promptDupes: false,
    promptedActionWindows: {},
    hideInterrupts: true,
    hideReactions: true,
    canSafelyLeave: true,
    showDeck: false,
    revealTopCard: false,
    mustShowPlotSelection: false,
    stats: { claim: 1, initiative: 0, gold: 0, reserve: 6, totalPower: 0 },
    ...promptState(),
    ...rest,
    cardPiles: {
        drawDeck: Array.from({ length: rest.numDrawCards ?? 30 }, (_, index) => ({
            uuid: `${name}-deck-${index}`,
            facedown: true,
            tokens: {}
        })),
        cardsInPlay: [],
        deadPile: [],
        discardPile: [],
        hand: [],
        outOfGamePile: [],
        plotDeck: [],
        plotDiscard: [],
        shadows: [],
        ...rest.cardPiles
    }
});

const game = (players, extra = {}) => ({
    id: 'fixture',
    name: 'Board fixture',
    owner: fixtureUsername,
    players: Object.fromEntries(players.map((p) => [p.name, p])),
    messages: [],
    spectators: [],
    started: true,
    startedAt: new Date(Date.now() - 754000).toISOString(),
    gameFormat: 'joust',
    gameVariant: 'none',
    maxPlayers: 2,
    manualMode: false,
    muteSpectators: false,
    useGameTimeLimit: false,
    useChessClocks: false,
    ...extra
});

const titleRelations = {
    '01206': { rivals: ['Master of Laws', 'Master of Coin'], supports: ['Hand of the King'] },
    '01207': { rivals: ['Master of Laws', 'Hand of the King'], supports: ['Master of Whispers'] },
    '01208': { rivals: ['Master of Coin', 'Master of Ships'], supports: ['Master of Laws'] },
    '01209': { rivals: ['Hand of the King', 'Master of Whispers'], supports: ['Master of Ships'] },
    '01210': { rivals: ['Master of Whispers', 'Master of Ships'], supports: ['Master of Coin'] },
    '01211': { rivals: [], supports: [] }
};

const plotCodes = ['01001', '01003', '01004', '01006', '01007', '01009', '01010'];

const empty = () => {
    const { card, hidden, faction } = createDeck();
    return game([
        player({
            name: fixtureUsername,
            seatNo: 1,
            phase: 'marshal',
            faction: faction('stark'),
            agenda: card('01027'),
            activePlot: card('01003'),
            stats: { claim: 1, initiative: 0, gold: 8, reserve: 6, totalPower: 0 },
            ...promptState({
                isActivePrompt: true,
                menuTitle: 'Marshal your cards',
                buttons: [{ text: 'Done', arg: 'done', promptId: 'p1' }]
            }),
            cardPiles: {
                hand: ['01141', '01143', '01144', '01154', '01153', '01157', '01145'].map((code) =>
                    card(code)
                ),
                plotDeck: plotCodes.slice(1).map((code) => card(code))
            }
        }),
        player({
            name: opponentName,
            seatNo: 2,
            phase: 'marshal',
            faction: faction('lannister'),
            agenda: card('01200'),
            activePlot: card('01010'),
            firstPlayer: true,
            stats: { claim: 1, initiative: 1, gold: 10, reserve: 6, totalPower: 0 },
            cardPiles: { hand: hidden(7, 'opphand'), plotDeck: hidden(6, 'oppplot') }
        })
    ]);
};

const midGame = () => {
    const { card, hidden, faction } = createDeck();
    return game([
        player({
            name: fixtureUsername,
            seatNo: 1,
            phase: 'challenge',
            faction: faction('stark', { power: 3 }),
            agenda: card('01027'),
            activePlot: card('01013'),
            stats: { claim: 1, initiative: 2, gold: 1, reserve: 6, totalPower: 6 },
            ...promptState({
                isActivePrompt: true,
                promptTitle: 'Challenges',
                menuTitle: 'Initiate a challenge?',
                buttons: [
                    { text: 'Military', arg: 'military', promptId: 'p1', icon: 'military' },
                    { text: 'Intrigue', arg: 'intrigue', promptId: 'p1', icon: 'intrigue' },
                    { text: 'Power', arg: 'power', promptId: 'p1', icon: 'power' },
                    { text: 'Done', arg: 'done', promptId: 'p1' }
                ]
            }),
            cardPiles: {
                cardsInPlay: [
                    card('01144', { power: 2, attachments: [card('01153')] }),
                    card('01146', { kneeled: true, tokens: { gold: 2 } }),
                    card('01143', { power: 1, tokens: { poison: 1 } }),
                    card('01145', { power: 5 }),
                    card('01154'),
                    card('01155', { kneeled: true })
                ],
                hand: ['01141', '01157', '01159', '01033'].map((code) => card(code)),
                discardPile: ['01142', '01041', '01036', '01156', '01045'].map((code) =>
                    card(code)
                ),
                deadPile: [card('01028')],
                plotDeck: plotCodes.slice(2).map((code) => card(code)),
                plotDiscard: [card('01001')]
            }
        }),
        player({
            name: opponentName,
            seatNo: 2,
            phase: 'challenge',
            faction: faction('lannister', { power: 2 }),
            agenda: card('01200'),
            activePlot: card('01016'),
            firstPlayer: true,
            numDrawCards: 24,
            stats: { claim: 1, initiative: 5, gold: 3, reserve: 6, totalPower: 4 },
            cardPiles: {
                cardsInPlay: [
                    card('01090', { power: 2 }),
                    card('01089', { kneeled: true, attachments: [card('01034')] }),
                    card('01084'),
                    card('01092', { kneeled: true }),
                    card('01097'),
                    card('01098')
                ],
                hand: hidden(5, 'opphand'),
                discardPile: ['01093', '01100'].map((code) => card(code)),
                deadPile: [card('01094')],
                plotDeck: hidden(5, 'oppplot'),
                plotDiscard: [card('01020')]
            }
        })
    ]);
};

const crowded = () => {
    const { card, hidden, faction } = createDeck();
    const ourCharacters = [
        card('01144', { power: 4, attachments: [card('01153'), card('01036')] }),
        card('01146', { kneeled: true, dupes: [card('01146')] }),
        card('01143', { power: 2 }),
        card('01145', { kneeled: true }),
        card('01141'),
        card('01142'),
        card('01031', { kneeled: true }),
        card('01029', { attachments: [card('01033')] }),
        card('01028'),
        card('01085', { controlled: true }),
        card('01086', { kneeled: true, power: 1 })
    ];
    const theirCharacters = [
        card('01090', { power: 3, attachments: [card('01096')] }),
        card('01089', { kneeled: true, dupes: [card('01089')] }),
        card('01084', { power: 2 }),
        card('01087', { kneeled: true }),
        card('01088'),
        card('01091'),
        card('01092', { kneeled: true }),
        card('01093'),
        card('01094'),
        card('01095')
    ];
    return game([
        player({
            name: fixtureUsername,
            seatNo: 1,
            phase: 'challenge',
            faction: faction('stark', { power: 5, kneeled: true }),
            agenda: card('01027'),
            activePlot: card('01007'),
            numDrawCards: 9,
            stats: { claim: 1, initiative: 3, gold: 2, reserve: 6, totalPower: 12 },
            ...promptState({
                isActivePrompt: true,
                promptTitle: 'Challenges',
                menuTitle: 'Initiate a challenge?',
                buttons: [
                    { text: 'Military', arg: 'military', promptId: 'p1', icon: 'military' },
                    { text: 'Intrigue', arg: 'intrigue', promptId: 'p1', icon: 'intrigue' },
                    { text: 'Power', arg: 'power', promptId: 'p1', icon: 'power' },
                    { text: 'Done', arg: 'done', promptId: 'p1' }
                ]
            }),
            cardPiles: {
                cardsInPlay: [
                    ...ourCharacters,
                    card('01154'),
                    card('01155', { kneeled: true }),
                    card('01156'),
                    card('01038'),
                    card('01039')
                ],
                hand: [
                    '01141',
                    '01157',
                    '01159',
                    '01033',
                    '01034',
                    '01040',
                    '01099',
                    '01092',
                    '01041'
                ].map((code) => card(code)),
                shadows: hidden(2, 'shadow'),
                outOfGamePile: [card('01094')],
                discardPile: ['01142', '01041', '01036', '01156', '01045', '01093', '01088'].map(
                    (code) => card(code)
                ),
                deadPile: ['01028', '01029', '01031'].map((code) => card(code)),
                plotDeck: plotCodes.slice(5).map((code) => card(code)),
                plotDiscard: plotCodes.slice(0, 4).map((code) => card(code))
            }
        }),
        player({
            name: opponentName,
            seatNo: 2,
            phase: 'challenge',
            faction: faction('lannister', { power: 4 }),
            agendas: [card('06018'), card('01198'), card('01199')],
            activePlot: card('01009'),
            firstPlayer: true,
            numDrawCards: 11,
            stats: { claim: 1, initiative: 1, gold: 0, reserve: 6, totalPower: 13 },
            cardPiles: {
                cardsInPlay: [
                    ...theirCharacters,
                    card('01097'),
                    card('01098', { kneeled: true }),
                    card('01099'),
                    card('01040')
                ],
                hand: hidden(8, 'opphand'),
                shadows: hidden(1, 'oppshadow'),
                discardPile: ['01093', '01100', '01088'].map((code) => card(code)),
                deadPile: ['01094', '01091'].map((code) => card(code)),
                plotDeck: hidden(3, 'oppplot'),
                plotDiscard: plotCodes.slice(0, 4).map((code) => card(code))
            }
        })
    ]);
};

const midGameTable = (options) => (options.players > 2 ? meleeTable(options) : midGame());

const opponentOf = (state) =>
    Object.values(state.players).find((each) => each.name !== fixtureUsername).name;

const drawPool = ['01141', '01142', '01143', '01157', '01153', '01154'];

const choosingFromHand = (options) => {
    const state = midGameTable(options);
    const me = state.players[fixtureUsername];
    me.cardPiles.hand = me.cardPiles.hand.map((card) => ({ ...card, selectable: true }));
    Object.assign(
        me,
        promptState({
            isActivePrompt: true,
            selectCard: true,
            selectToggle: { limit: 2 },
            selectOrder: true,
            promptTitle: 'Intrigue claim',
            menuTitle: 'Select 2 cards to discard',
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1' }]
        })
    );
    return state;
};

const choosingFromTheirHand = (options) => {
    const state = midGameTable(options);
    const them = state.players[opponentOf(state)];
    them.cardPiles.hand = them.cardPiles.hand.map((card, index) => {
        const code = drawPool[index % drawPool.length];
        return { ...card, selectable: true, facedown: false, code, name: cardData[code].name };
    });
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            selectCard: true,
            menuTitle: 'Select a card to discard',
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1' }]
        })
    );
    return state;
};

const plotSelection = () => {
    const state = empty();
    const me = state.players[fixtureUsername];
    const opponent = state.players[opponentName];
    for (const p of [me, opponent]) {
        p.phase = 'plot';
        p.activePlot = undefined;
        p.stats = { ...p.stats, gold: 0 };
    }
    me.cardPiles.plotDeck = plotCodes.map((code, index) => ({
        ...me.cardPiles.plotDeck[index % me.cardPiles.plotDeck.length],
        uuid: `plot-${code}`,
        code,
        name: cardData[code].name,
        selectable: true
    }));
    Object.assign(
        me,
        promptState({
            isActivePrompt: true,
            menuTitle: 'Select a plot',
            selectCard: true,
            selectToggle: { replace: true },
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1', disabled: true }]
        })
    );
    return state;
};

const choosingFromTheirPlots = (options) => {
    const state = midGameTable(options);
    const them = state.players[opponentOf(state)];
    them.cardPiles.plotDeck = plotCodes.map((code, index) => ({
        ...them.cardPiles.plotDeck[index % them.cardPiles.plotDeck.length],
        uuid: `their-plot-${code}`,
        code,
        name: cardData[code].name,
        facedown: false,
        selectable: true
    }));
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            selectCard: true,
            promptTitle: 'The Crow is a Tricksy Bird',
            menuTitle: 'Select a plot',
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1', disabled: true }]
        })
    );
    return state;
};

const choosingFromDiscard = (options) => {
    const state = midGameTable(options);
    const me = state.players[fixtureUsername];
    me.cardPiles.discardPile = me.cardPiles.discardPile.map((card) => ({
        ...card,
        selectable: card.type === 'character',
        unselectable: card.type !== 'character'
    }));
    Object.assign(
        me,
        promptState({
            isActivePrompt: true,
            promptTitle: 'Put into play',
            menuTitle: 'Select a character from your discard pile',
            buttons: [{ text: 'Cancel', arg: 'cancel', promptId: 'p1', cancel: true }]
        })
    );
    return state;
};

const searchingDeck = (options) => {
    const state = midGameTable(options);
    const me = state.players[fixtureUsername];
    const codes = ['01142', '01144', '01089', '01160'];
    me.cardPiles.drawDeck = me.cardPiles.drawDeck.map((card, index) =>
        index < 8
            ? {
                  uuid: card.uuid,
                  code: codes[index % codes.length],
                  type: 'character',
                  tokens: {},
                  selectable: index % 2 === 1,
                  unselectable: index % 2 === 0
              }
            : card
    );
    Object.assign(
        me,
        promptState({
            isActivePrompt: true,
            promptTitle: 'Search',
            menuTitle: 'Select a character from your deck',
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1' }]
        })
    );
    return state;
};

const choosingOnBoard = (options) => {
    if (options.players > 2) {
        return meleeChoosing(options);
    }
    const state = midGame();
    const me = state.players[fixtureUsername];
    const opponent = state.players[opponentName];
    let first = true;
    me.cardPiles.cardsInPlay = me.cardPiles.cardsInPlay.map((card) => {
        if (card.type !== 'character') {
            return { ...card, unselectable: true };
        }
        const chosen = first;
        first = false;
        return { ...card, selectable: true, selected: chosen };
    });
    opponent.cardPiles.cardsInPlay = opponent.cardPiles.cardsInPlay.map((card) => ({
        ...card,
        unselectable: true
    }));
    Object.assign(
        me,
        promptState({
            isActivePrompt: true,
            selectCard: true,
            selectToggle: { limit: 2 },
            promptTitle: 'Military claim',
            menuTitle: 'Select 2 characters to kill',
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1' }]
        })
    );
    return state;
};

const namingCard = (options) => {
    const state = midGameTable(options);
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            promptTitle: "The Hand's Judgment",
            menuTitle: 'Name a card',
            controls: [
                {
                    type: 'card-name',
                    command: 'menuButton',
                    method: 'selectCardName',
                    promptId: 'p1'
                }
            ],
            buttons: [{ text: 'Cancel', arg: 'cancel', promptId: 'p1', cancel: true }]
        })
    );
    return state;
};

const choosingX = (options) => {
    const state = midGameTable(options);
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            promptTitle: 'Gifts for the Widow',
            menuTitle: 'Select value of X',
            controls: [
                {
                    type: 'select-from-values',
                    command: 'menuButton',
                    method: 'resolveCost',
                    promptId: 'p1',
                    selectableValues: ['6', '5', '4', '3', '2', '1', '0']
                }
            ]
        })
    );
    return state;
};

const reactionWindow = () => {
    const state = crowded();
    const me = state.players[fixtureUsername];
    const reacting = ['01144', '01146', '01145'];
    const choose = (card) =>
        reacting.includes(card.code)
            ? { ...card, selectable: true }
            : { ...card, unselectable: true };
    me.cardPiles.cardsInPlay = me.cardPiles.cardsInPlay.map(choose);
    me.cardPiles.hand = me.cardPiles.hand.map((card) =>
        card.code === '01159' ? { ...card, selectable: true } : { ...card, unselectable: true }
    );
    const opponent = state.players[opponentName];
    opponent.cardPiles.cardsInPlay = opponent.cardPiles.cardsInPlay.map((card) => ({
        ...card,
        unselectable: true
    }));
    const fromDiscard =
        me.cardPiles.discardPile.find((card) => card.code === '01045') ||
        me.cardPiles.discardPile[0];
    Object.assign(
        me,
        promptState({
            isActivePrompt: true,
            selectCard: true,
            promptTitle: 'Military Challenge',
            menuTitle: 'Any reactions to the challenge being won?',
            buttons: [
                {
                    text: `${fromDiscard.name} (discard pile)`,
                    arg: fromDiscard.uuid,
                    promptId: 'p1',
                    card: { code: fromDiscard.code }
                },
                { text: "Don't ask again this phase", arg: 'passAndPauseForPhase', promptId: 'p1' },
                { text: 'Pass', arg: 'done', promptId: 'p1' }
            ]
        })
    );
    return state;
};

const possibleResponder = (options) => {
    const state = midGameTable(options);
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            selectCard: true,
            promptTitle: 'Military Challenge',
            menuTitle: 'Any reactions to the challenge being won?',
            controls: [
                {
                    type: 'response-delay',
                    duration: 600000,
                    abilityWord: 'reaction',
                    promptId: 'p1'
                }
            ],
            buttons: [
                { text: 'Pass', arg: 'done', promptId: 'p1' },
                { text: 'Wait', arg: 'wait', promptId: 'p1', pausesTimer: true },
                { text: "Don't ask again this phase", arg: 'passAndPauseForPhase', promptId: 'p1' }
            ]
        })
    );
    return state;
};

const manyChoices = (options) => {
    const state = midGameTable(options);
    const names = Object.entries(cardData)
        .filter(([, data]) => data.type === 'character')
        .slice(0, 12);
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            promptTitle: 'Search your deck',
            menuTitle: 'Select a character to put into play',
            buttons: [
                ...names.map(([code, data], index) => ({
                    text: data.name,
                    arg: `c${index}`,
                    promptId: 'p1',
                    card: { code }
                })),
                { text: 'Done', arg: 'done', promptId: 'p1', cancel: true }
            ]
        })
    );
    return state;
};

const rainsPlotSelection = () => {
    const state = plotSelection();
    const me = state.players[fixtureUsername];
    me.agendas = [{ ...me.agendas[0], code: '05045', name: cardData['05045'].name, uuid: 'rains' }];
    const schemes = ['05049', '05050'].map((code) => ({
        uuid: `scheme-${code}`,
        code,
        name: cardData[code].name,
        type: 'plot',
        facedown: false,
        tokens: {},
        attachments: [],
        childCards: [],
        dupes: [],
        selectable: true,
        group: 'Scheme'
    }));
    me.cardPiles.plotDeck = [
        ...me.cardPiles.plotDeck.map((plot) => ({ ...plot, group: 'Plot' })),
        ...schemes
    ];
    return state;
};

const meleeSeats = [
    {
        name: fixtureUsername,
        faction: 'stark',
        title: '01208',
        characters: ['01144', '01146', '01143', '01145'],
        locations: ['01154', '01155'],
        stats: { claim: 1, initiative: 2, gold: 3, reserve: 6, totalPower: 5 }
    },
    {
        name: 'Ann',
        faction: 'baratheon',
        title: '01211',
        characters: ['01052', '01047', '01048', '01050', '01046'],
        locations: ['01059'],
        stats: { claim: 1, initiative: 4, gold: 2, reserve: 6, totalPower: 7 }
    },
    {
        name: 'Bob',
        faction: 'greyjoy',
        title: '01209',
        characters: ['01068', '01069', '01067', '01071', '01065'],
        locations: ['01078'],
        stats: { claim: 1, initiative: 1, gold: 5, reserve: 6, totalPower: 3 }
    },
    {
        name: 'Cy',
        faction: 'martell',
        title: '01207',
        characters: ['01109', '01105', '01104', '01103'],
        locations: ['01117'],
        stats: { claim: 2, initiative: 0, gold: 4, reserve: 5, totalPower: 9 }
    },
    {
        name: 'Di',
        faction: 'thenightswatch',
        title: '01210',
        characters: ['01126', '01124', '01122', '01123'],
        locations: ['01136', '01137'],
        stats: { claim: 1, initiative: 3, gold: 1, reserve: 7, totalPower: 4 }
    },
    {
        name: 'Ed',
        faction: 'tyrell',
        title: '01206',
        characters: ['01181', '01185', '01183', '01180'],
        locations: ['01192'],
        stats: { claim: 1, initiative: 2, gold: 6, reserve: 6, totalPower: 6 }
    }
];

const meleeGame = ({ players = 4, titles = true } = {}) => {
    const count = Math.min(6, Math.max(3, Number(players) || 4));
    const { card, hidden, faction } = createDeck();
    const seats = meleeSeats.slice(0, count).map((seat, index) => {
        const isMe = seat.name === fixtureUsername;
        return player({
            name: seat.name,
            seatNo: index + 1,
            phase: 'challenge',
            faction: faction(seat.faction, { power: index % 3 }),
            agenda: card(index === 0 ? '01027' : '01198'),
            activePlot: card(plotCodes[index % plotCodes.length]),
            title: titles ? card(seat.title, titleRelations[seat.title]) : undefined,
            firstPlayer: index === 1,
            numDrawCards: 20 + index,
            stats: seat.stats,
            ...promptState({ menuTitle: 'Waiting for Ann to initiate a challenge' }),
            cardPiles: {
                cardsInPlay: [
                    ...seat.characters.map((code, at) =>
                        card(code, { kneeled: at === 1, power: at === 0 ? 2 : 0 })
                    ),
                    ...seat.locations.map((code) => card(code))
                ],
                hand: isMe
                    ? ['01141', '01157', '01159', '01033'].map((code) => card(code))
                    : hidden(4 + (index % 3), `${seat.name}-hand`),
                discardPile: isMe ? ['01142', '01041'].map((code) => card(code)) : [],
                deadPile: [],
                plotDeck: isMe
                    ? plotCodes.slice(2).map((code) => card(code))
                    : hidden(4, `${seat.name}-plot`),
                plotDiscard: [card(plotCodes[(index + 1) % plotCodes.length])]
            }
        });
    });
    return game(seats, { gameFormat: 'melee', maxPlayers: count });
};

const meleeName = (state, at) => Object.values(state.players).find((p) => p.seatNo === at)?.name;

const meleeTable = (options) => {
    const state = meleeGame(options);
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            promptTitle: 'Challenges',
            menuTitle: 'Initiate a challenge?',
            buttons: [
                { text: 'Military', arg: 'military', promptId: 'p1', icon: 'military' },
                { text: 'Intrigue', arg: 'intrigue', promptId: 'p1', icon: 'intrigue' },
                { text: 'Power', arg: 'power', promptId: 'p1', icon: 'power' },
                { text: 'Done', arg: 'done', promptId: 'p1' }
            ]
        })
    );
    return state;
};

const meleeChoosing = (options) => {
    const state = meleeGame(options);
    const count = Object.keys(state.players).length;
    const targets = [meleeName(state, 2), meleeName(state, count)];
    for (const each of Object.values(state.players)) {
        const target = targets.includes(each.name);
        each.cardPiles.cardsInPlay = each.cardPiles.cardsInPlay.map((card) =>
            target && card.type === 'character'
                ? { ...card, selectable: true }
                : { ...card, unselectable: true }
        );
    }
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            selectCard: true,
            promptTitle: 'Military claim',
            menuTitle: 'Select a character to kill',
            buttons: [{ text: 'Done', arg: 'done', promptId: 'p1' }]
        })
    );
    return state;
};

const meleeTitleSelection = (options) => {
    const state = meleeGame({ ...options, titles: false });
    for (const each of Object.values(state.players)) {
        each.phase = 'plot';
    }
    const titles = ['01206', '01207', '01208', '01209', '01210', '01211'];
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            menuTitle: 'Select a title',
            buttons: titles.map((code) => ({
                text: cardData[code].name,
                arg: `title-${code}`,
                method: 'chooseTitle',
                promptId: 'titles',
                card: { code, name: cardData[code].name, type: 'title' }
            }))
        })
    );
    return state;
};

const choosingFirstPlayer = (options) => {
    const state = midGameTable(options);
    for (const each of Object.values(state.players)) {
        each.phase = 'plot';
    }
    const names = Object.values(state.players)
        .sort((one, two) => one.seatNo - two.seatNo)
        .map((each) => each.name);
    Object.assign(
        state.players[fixtureUsername],
        promptState({
            isActivePrompt: true,
            menuTitle: 'Select first player',
            buttons: names.map((name) => ({ text: name, arg: name, promptId: 'first' }))
        })
    );
    return state;
};

export const boardFixtures = {
    mid: { label: 'Mid-game', build: midGameTable },
    empty: { label: 'Empty board', only: 'joust', build: empty },
    crowded: { label: 'Crowded board', only: 'joust', build: crowded },
    plots: { label: 'Choose a plot', only: 'joust', build: plotSelection },
    rains: { label: 'Choose a plot (Rains)', only: 'joust', build: rainsPlotSelection },
    titles: { label: 'Choose a title', only: 'melee', build: meleeTitleSelection },
    firstPlayer: { label: 'Choose the first player', build: choosingFirstPlayer },
    select: { label: 'Choose on the board', build: choosingOnBoard },
    hand: { label: 'Choose from your hand', build: choosingFromHand },
    theirHand: { label: 'Choose from their hand', build: choosingFromTheirHand },
    theirPlots: { label: 'Choose from their plots', build: choosingFromTheirPlots },
    discard: { label: 'Choose from your discard', build: choosingFromDiscard },
    search: { label: 'Search your deck', build: searchingDeck },
    choices: { label: 'Many buttons', build: manyChoices },
    lookup: { label: 'Name a card', build: namingCard },
    xValue: { label: 'Choose X', build: choosingX },
    reaction: { label: 'Reactions', only: 'joust', build: reactionWindow },
    responder: { label: 'Reactions (countdown)', build: possibleResponder }
};

export const suits = ({ only }, players) =>
    !only || only === (Number(players) > 2 ? 'melee' : 'joust');

const nextAround = (players, from) => {
    const ordered = [...players].sort((one, two) => two.seatNo - one.seatNo);
    const at = ordered.indexOf(from);
    return ordered[(at + 1) % ordered.length];
};

let revealed = 0;
const fixtureCard = (code, uuid) => ({
    uuid,
    code,
    name: cardData[code]?.name,
    type: cardData[code]?.type,
    facedown: false,
    power: 0,
    tokens: {},
    attachments: [],
    childCards: [],
    dupes: [],
    kneeled: false
});
const playing = (state) => Object.values(state.players).filter((each) => !each.eliminated);

const addMessage = (state, message) => {
    state.messages = [...state.messages, { date: new Date().toISOString(), message }];
};

const takeFromDeck = (me, count, from = 0) => {
    const taken = me.cardPiles.drawDeck.slice(0, count);
    me.cardPiles.drawDeck = me.cardPiles.drawDeck.slice(count);
    me.numDrawCards = me.cardPiles.drawDeck.length;
    return taken.map(({ uuid }, index) =>
        fixtureCard(drawPool[(from + index) % drawPool.length], uuid)
    );
};

const replacePlot = (player, index = 0) => {
    if (player.activePlot) {
        player.cardPiles.plotDiscard = [...player.cardPiles.plotDiscard, player.activePlot];
    }
    revealed++;
    player.activePlot = fixtureCard(
        plotCodes[(revealed + index) % plotCodes.length],
        `revealed-${revealed}`
    );
};

const interruptTime = 5000;
const interruptPrompt = () =>
    promptState({
        isActivePrompt: true,
        selectCard: true,
        menuTitle: 'Any interrupts to initiative being compared?',
        controls: [
            {
                type: 'response-delay',
                duration: interruptTime,
                abilityWord: 'interrupt',
                promptId: 'p1'
            }
        ],
        buttons: [
            { text: 'Pass', arg: 'done', promptId: 'p1' },
            { text: 'Wait', arg: 'wait', promptId: 'p1', pausesTimer: true },
            { text: "Don't ask again this phase", arg: 'passAndPauseForPhase', promptId: 'p1' }
        ]
    });

const ask = (state, asked) => {
    for (const each of playing(state)) {
        hideChoices(each);
        Object.assign(
            each,
            each === asked ? interruptPrompt() : promptState({ selectCard: false })
        );
    }
};

const rivalOf = (state) => playing(state).find((each) => each.name !== fixtureUsername);

const turnPlots = (state, tied = true) => {
    delete state.initiativeTie;
    playing(state).forEach((each, index) => {
        each.phase = 'plot';
        each.firstPlayer = false;
        replacePlot(each, index);
        each.stats = { ...each.stats, initiative: tied ? 4 : 2 + index };
    });
};

const turnAndAskRival = (state) => {
    turnPlots(state);
    ask(state, rivalOf(state));
};

const initiativeValues = (state, tie) =>
    playing(state).map((each, index) => ({
        name: each.name,
        initiative: each.stats.initiative,
        power: tie === 'power' ? 3 + index * 2 : 5
    }));

const chooseWinner = (state, chooser) => {
    ask(state, null);
    Object.assign(
        chooser,
        promptState({
            isActivePrompt: true,
            menuTitle: 'Choose player to win initiative',
            buttons: playing(state).map(({ name }) => ({ text: name, arg: name, promptId: 'tie' }))
        })
    );
    state.initiativeTie = { chooser: chooser.name, values: initiativeValues(state) };
};

const compareInitiative = (state, tie = 'coin', chosen) => {
    ask(state, null);
    delete state.initiativeTie;
    const values = initiativeValues(state, tie);
    const top = Math.max(...values.map((value) => value.initiative));
    const leaders = values.filter((value) => value.initiative === top);
    const lowest = Math.min(...leaders.map((value) => value.power));
    const lowestLeaders = leaders.filter((value) => value.power === lowest);
    state.initiative = {
        round: revealed,
        winner: chosen?.winner ?? lowestLeaders[revealed % lowestLeaders.length].name,
        chosenBy: chosen?.by,
        values,
        initiativeTied: leaders.length > 1,
        powerTied: lowestLeaders.length > 1
    };
};

const revealPlots = (state, tie) => {
    turnPlots(state, !!tie);
    compareInitiative(state, tie);
};

const timeLimitMinutes = 55;
const chessClockMinutes = 30;
const chessClockDelay = 5;
const stoppedTimer = (minutes, delaySeconds = 0) => ({
    active: false,
    paused: false,
    startedAt: null,
    timeLeft: minutes * 60 * 1000,
    delayLeft: delaySeconds * 1000
});

const setTimers = (state, limitUsed, clockUsed) => {
    if (state.useGameTimeLimit) {
        state.timeLimit = stoppedTimer(timeLimitMinutes - limitUsed);
    }
    if (state.useChessClocks) {
        for (const each of Object.values(state.players)) {
            each.chessClock = stoppedTimer(chessClockMinutes - clockUsed, chessClockDelay);
        }
    }
};

const runTimer = (timer, active, paused, delaySeconds = 0) => {
    if (!timer) {
        return;
    }
    const now = Date.now();
    Object.assign(timer, clockAt(timer, now));
    if (active && !timer.active) {
        timer.delayLeft = delaySeconds * 1000;
    }
    Object.assign(timer, { active, paused, startedAt: active && !paused ? now : null });
};

const timersOf = (state) =>
    [state.timeLimit, ...Object.values(state.players).map((each) => each.chessClock)].filter(
        Boolean
    );

export const runTimers = (state) => {
    const players = Object.values(state.players);
    const running = !state.gameOver && players.every((each) => each.phase !== 'setup');
    const paused = !!state.clockPaused && !state.gameOver;
    runTimer(state.timeLimit, running && state.timeLimit?.timeLeft > 0, paused);
    for (const each of players) {
        runTimer(
            each.chessClock,
            running && !each.eliminated && each.isActivePrompt,
            paused && !each.eliminated,
            chessClockDelay
        );
    }
};

export const addTimers = (state, { limit, clocks }) => {
    Object.assign(state, {
        useGameTimeLimit: limit,
        gameTimeLimit: limit ? timeLimitMinutes : undefined,
        useChessClocks: clocks,
        chessClockTimeLimit: clocks ? chessClockMinutes : undefined,
        chessClockDelay: clocks ? chessClockDelay : undefined
    });
    setTimers(state, 12, 5);
    runTimers(state);
};

const startGame = (state) => {
    for (const each of Object.values(state.players)) {
        Object.assign(each, promptState({ selectCard: false }), {
            phase: 'setup',
            activePlot: undefined,
            title: undefined,
            eliminated: false,
            eliminatedReason: undefined,
            standing: undefined
        });
        Object.assign(each.cardPiles, {
            cardsInPlay: [],
            deadPile: [],
            discardPile: [],
            plotDiscard: []
        });
        hideChoices(each);
    }
    setTimers(state, 0, 0);
    const rival = state.players[opponentOf(state)];
    rival.agendas = [rival.agendas[0], { ...rival.agendas[0], uuid: 'second-agenda' }];
    Object.assign(state, {
        startedAt: new Date().toISOString(),
        finishedAt: undefined,
        gameOver: false,
        winners: undefined,
        winReason: undefined
    });
};

const endGame = (state, winner) => {
    const players = Object.values(state.players);
    if (winner && players.length > 2 && playing(state).length === players.length) {
        const last = players
            .filter((each) => ![winner, fixtureUsername].includes(each.name))
            .at(-1);
        Object.assign(last, { eliminated: true, eliminatedReason: 'decked' });
    }
    for (const each of players) {
        // Still in setup, the board would show the game's start again before its end
        if (each.phase === 'setup') {
            each.phase = 'plot';
        }
        const won = each.name === winner;
        each.standing = winner && (won ? 1 : each.eliminated ? players.length : 2);
        each.stats = {
            ...each.stats,
            totalPower: won ? 15 : Math.min(each.stats.totalPower, 11)
        };
        hideChoices(each);
        Object.assign(each, promptState({ selectCard: false }));
    }
    Object.assign(state.players[fixtureUsername], {
        isActivePrompt: true,
        promptTitle: 'Game Won',
        menuTitle: winner ? `${winner} has won the game!` : 'Nobody wins the game',
        buttons: [
            { arg: 'continue', text: 'Continue Playing', promptId: 'over' },
            { arg: 'rematch', text: 'Rematch', promptId: 'over' }
        ]
    });
    Object.assign(state, {
        finishedAt: new Date().toISOString(),
        gameOver: true,
        winners: winner ? [winner] : [],
        winReason: winner ? 'power' : 'draw'
    });
};

const hideChoices = (player) => {
    for (const [pile, cards] of Object.entries(player.cardPiles)) {
        const hidden = pile === 'drawDeck' || (pile === 'hand' && player.name !== fixtureUsername);
        player.cardPiles[pile] = cards.map((card) =>
            hidden
                ? { uuid: card.uuid, facedown: true, tokens: {} }
                : { ...card, selectable: false, unselectable: false, selected: false }
        );
    }
};

const phases = [
    'setup',
    'plot',
    'draw',
    'marshal',
    'challenge',
    'dominance',
    'standing',
    'taxation'
];

export const fixtureActions = {
    Game: {
        start: { label: 'Start', reopen: true, apply: startGame },
        win: { label: 'Win', reopen: true, apply: (state) => endGame(state, fixtureUsername) },
        lose: {
            label: 'Lose',
            reopen: true,
            apply: (state) =>
                endGame(state, playing(state).find((each) => each.name !== fixtureUsername).name)
        },
        noWinner: { label: 'No winner', reopen: true, apply: (state) => endGame(state) },
        eliminate: {
            label: 'Eliminate a player',
            only: 'melee',
            apply: (state) => {
                const out = playing(state).find((each) => each.name !== fixtureUsername);
                if (playing(state).length > 2) {
                    Object.assign(out, { eliminated: true, eliminatedReason: 'decked' });
                }
            }
        }
    },
    Clocks: {
        pause: {
            label: 'Pause or unpause',
            apply: (state) => {
                state.clockPaused = !state.clockPaused;
            }
        },
        low: {
            label: 'Nearly out of time',
            apply: (state) => {
                for (const timer of timersOf(state)) {
                    timer.timeLeft = timer === state.timeLimit ? 299 * 1000 : 59 * 1000;
                    timer.startedAt = null;
                }
            }
        },
        out: {
            label: 'Out of time',
            apply: (state) => {
                for (const timer of timersOf(state)) {
                    Object.assign(timer, { timeLeft: 0, delayLeft: 0, startedAt: null });
                }
            }
        }
    },
    Round: {
        pass: {
            label: 'Pass the turn',
            apply: (state) => {
                const players = playing(state);
                const acting =
                    players.find((each) => each.isActivePrompt) ?? state.players[fixtureUsername];
                const next = nextAround(players, acting);
                for (const each of players) {
                    hideChoices(each);
                    Object.assign(
                        each,
                        promptState({ selectCard: false, menuTitle: `Waiting for ${next.name}` })
                    );
                }
                Object.assign(next, {
                    isActivePrompt: true,
                    promptTitle: 'Challenges',
                    menuTitle: 'Initiate a challenge?',
                    buttons:
                        next.name === fixtureUsername
                            ? [{ text: 'Done', arg: 'done', promptId: 'p1' }]
                            : []
                });
            }
        },
        phase: {
            label: 'Next phase',
            apply: (state) => {
                for (const each of Object.values(state.players)) {
                    each.phase = phases[phases.indexOf(each.phase) + 1] ?? 'plot';
                }
            }
        },
        endRound: {
            label: 'End the round',
            apply: (state) => {
                const ended = state.messages.filter(
                    (entry) => entry.message?.alert?.type === 'endofround'
                ).length;
                playing(state).forEach((each, index) => {
                    each.stats = {
                        ...each.stats,
                        totalPower: each.stats.totalPower + (index % 3)
                    };
                });
                addMessage(state, {
                    alert: { type: 'endofround', message: ['End of round ', ended + 1] }
                });
            }
        },
        titles: {
            label: 'New titles',
            only: 'melee',
            apply: (state) => {
                const players = playing(state);
                revealed++;
                const titles = players.map((each) => each.title).filter(Boolean);
                players.forEach((each, index) => {
                    const title = titles[(index + 1) % titles.length];
                    each.title = title && { ...title, uuid: `${title.code}-${revealed}` };
                });
            }
        }
    },
    'Reveal plots': {
        plots: { label: 'No wait: no tie', apply: (state) => revealPlots(state) },
        plotsPower: {
            label: 'No wait: lowest power',
            apply: (state) => revealPlots(state, 'power')
        },
        plotsCoin: { label: 'No wait: coin toss', apply: (state) => revealPlots(state, 'coin') },
        plotsWaiting: {
            label: 'Wait: rival passes',
            apply: turnAndAskRival,
            then: [{ after: interruptTime, apply: (state) => compareInitiative(state) }]
        },
        plotsRaised: {
            label: 'Wait: rival gets +3',
            apply: turnAndAskRival,
            then: [
                {
                    after: 4000,
                    apply: (state) => {
                        const rival = rivalOf(state);
                        rival.stats = {
                            ...rival.stats,
                            initiative: rival.stats.initiative + 3
                        };
                    }
                },
                { after: 2000, apply: (state) => compareInitiative(state) }
            ]
        },
        plotsAsked: {
            label: 'Wait: you are asked',
            apply: (state) => {
                turnPlots(state);
                ask(state, state.players[fixtureUsername]);
            },
            then: [
                {
                    after: interruptTime,
                    answered: true,
                    onWait: (state) => {
                        const me = state.players[fixtureUsername];
                        me.controls = me.controls.map((control) => ({ ...control, paused: true }));
                        me.buttons = me.buttons.filter((button) => button.arg !== 'wait');
                    },
                    apply: (state) => ask(state, rivalOf(state))
                },
                { after: 4000, apply: (state) => compareInitiative(state) }
            ]
        },
        plotsRivalChooses: {
            label: 'Tie: rival chooses',
            apply: turnAndAskRival,
            then: [
                { after: 3500, apply: (state) => chooseWinner(state, rivalOf(state)) },
                {
                    after: 5000,
                    apply: (state) =>
                        compareInitiative(state, 'coin', {
                            by: rivalOf(state).name,
                            winner: fixtureUsername
                        })
                }
            ]
        },
        plotsYouChoose: {
            label: 'Tie: you choose',
            apply: (state) => {
                turnPlots(state);
                chooseWinner(state, state.players[fixtureUsername]);
            },
            then: [
                {
                    answered: true,
                    apply: (state, winner) =>
                        compareInitiative(state, 'coin', { by: fixtureUsername, winner })
                }
            ]
        },
        scheme: {
            label: 'Only your plot',
            apply: (state) => replacePlot(state.players[fixtureUsername])
        }
    },
    'Your cards': {
        draw: {
            label: 'Draw a card',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                const { hand } = me.cardPiles;
                me.cardPiles.hand = [...hand, ...takeFromDeck(me, 1, hand.length)];
            }
        },
        newHand: {
            label: 'Draw a new hand',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                me.cardPiles.discardPile = [...me.cardPiles.hand, ...me.cardPiles.discardPile];
                me.cardPiles.hand = takeFromDeck(me, 7);
            }
        },
        play: {
            label: 'Play a character',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const card = cardPiles.hand.find((entry) => entry.type === 'character');
                if (card) {
                    cardPiles.hand = cardPiles.hand.filter((entry) => entry !== card);
                    cardPiles.cardsInPlay = [...cardPiles.cardsInPlay, card];
                }
            }
        },
        dupe: {
            label: 'Play a duplicate',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const target = cardPiles.cardsInPlay.find((entry) => entry.type === 'character');
                const card = cardPiles.hand.find((entry) => entry.type === 'character');
                if (card && target) {
                    cardPiles.hand = cardPiles.hand.filter((entry) => entry !== card);
                    target.dupes = [
                        ...target.dupes,
                        { ...card, code: target.code, name: target.name }
                    ];
                }
            }
        },
        kill: {
            label: 'Kill a character',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const card = cardPiles.cardsInPlay.find((entry) => entry.type === 'character');
                if (card) {
                    cardPiles.cardsInPlay = cardPiles.cardsInPlay.filter((entry) => entry !== card);
                    cardPiles.deadPile = [
                        { ...card, attachments: [], kneeled: false },
                        ...cardPiles.deadPile
                    ];
                }
            }
        },
        pillage: {
            label: 'Get pillaged',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                const { discardPile } = me.cardPiles;
                me.cardPiles.discardPile = [
                    ...takeFromDeck(me, 1, discardPile.length),
                    ...discardPile
                ];
            }
        }
    },
    Animations: {
        drawThree: {
            label: 'Draw three cards',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                const { hand } = me.cardPiles;
                me.cardPiles.hand = [...hand, ...takeFromDeck(me, 3, hand.length)];
            }
        },
        manyLocations: {
            label: 'Play twenty locations',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const codes = ['01038', '01039', '01040', '01154', '01155', '01156'];
                revealed++;
                cardPiles.cardsInPlay = [
                    ...cardPiles.cardsInPlay,
                    ...Array.from({ length: 20 }, (_, index) =>
                        fixtureCard(codes[index % codes.length], `location-${revealed}-${index}`)
                    )
                ];
            }
        },
        killThree: {
            label: 'Kill three characters',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const killed = cardPiles.cardsInPlay
                    .filter((entry) => entry.type === 'character')
                    .slice(0, 3);
                cardPiles.cardsInPlay = cardPiles.cardsInPlay.filter(
                    (entry) => !killed.includes(entry)
                );
                cardPiles.deadPile = [
                    ...killed
                        .reverse()
                        .map((card) => ({ ...card, attachments: [], kneeled: false })),
                    ...cardPiles.deadPile
                ];
            }
        },
        theirKillThree: {
            label: 'Opponent loses three',
            only: 'joust',
            apply: (state) => {
                const { cardPiles } = state.players[opponentOf(state)];
                const killed = cardPiles.cardsInPlay
                    .filter((entry) => entry.type === 'character')
                    .slice(0, 3);
                cardPiles.cardsInPlay = cardPiles.cardsInPlay.filter(
                    (entry) => !killed.includes(entry)
                );
                cardPiles.deadPile = [
                    ...killed
                        .reverse()
                        .map((card) => ({ ...card, attachments: [], kneeled: false })),
                    ...cardPiles.deadPile
                ];
            }
        },
        discardThree: {
            label: 'Discard three from hand',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const discarded = cardPiles.hand.slice(0, 3);
                cardPiles.hand = cardPiles.hand.slice(3);
                cardPiles.discardPile = [...discarded.reverse(), ...cardPiles.discardPile];
            }
        },
        millThree: {
            label: 'Discard three from deck',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                const { discardPile } = me.cardPiles;
                me.cardPiles.discardPile = [
                    ...takeFromDeck(me, 3, discardPile.length).reverse(),
                    ...discardPile
                ];
            }
        },
        deckToDead: {
            label: 'Deck to dead pile',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                me.cardPiles.deadPile = [...takeFromDeck(me, 1, 2), ...me.cardPiles.deadPile];
            }
        },
        deckToPlay: {
            label: 'Deck into play',
            apply: (state) => {
                const me = state.players[fixtureUsername];
                me.cardPiles.cardsInPlay = [...me.cardPiles.cardsInPlay, ...takeFromDeck(me, 1, 2)];
            }
        },
        toShadows: {
            label: 'Hand to shadows',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const card = cardPiles.hand.find((entry) => entry.type === 'character');
                if (card) {
                    cardPiles.hand = cardPiles.hand.filter((entry) => entry !== card);
                    cardPiles.shadows = [...cardPiles.shadows, { ...card, facedown: true }];
                }
            }
        },
        fromShadows: {
            label: 'Shadows into play',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const [card] = cardPiles.shadows;
                if (card) {
                    cardPiles.shadows = cardPiles.shadows.slice(1);
                    cardPiles.cardsInPlay = [
                        ...cardPiles.cardsInPlay,
                        { ...card, facedown: false }
                    ];
                }
            }
        },
        killAsShadowsMove: {
            label: 'Kill two as shadows open or close',
            apply: (state) => {
                const { cardPiles } = state.players[fixtureUsername];
                const [shadow] = cardPiles.shadows;
                if (shadow) {
                    cardPiles.shadows = cardPiles.shadows.slice(1);
                    cardPiles.cardsInPlay = [
                        ...cardPiles.cardsInPlay,
                        { ...shadow, facedown: false }
                    ];
                } else {
                    const card = cardPiles.hand.find((entry) => entry.type === 'character');
                    if (card) {
                        cardPiles.hand = cardPiles.hand.filter((entry) => entry !== card);
                        cardPiles.shadows = [{ ...card, facedown: true }];
                    }
                }
                const killed = cardPiles.cardsInPlay
                    .filter((entry) => entry.type === 'character' && entry !== shadow)
                    .slice(0, 2);
                cardPiles.cardsInPlay = cardPiles.cardsInPlay.filter(
                    (entry) => !killed.includes(entry)
                );
                cardPiles.deadPile = [
                    ...killed
                        .reverse()
                        .map((card) => ({ ...card, attachments: [], kneeled: false })),
                    ...cardPiles.deadPile
                ];
            }
        }
    },
    Chat: {
        log: {
            label: 'Log a line',
            apply: (state) => {
                const us = { name: fixtureUsername, argType: 'nonAvatarPlayer' };
                const them = { name: opponentOf(state), argType: 'nonAvatarPlayer' };
                const tyrion = { code: '01088', label: 'Tyrion Lannister', argType: 'card' };
                const lines = [
                    [them, ' draws 2 cards'],
                    [them, ' uses ', tyrion, ' to gain 2 gold'],
                    { alert: { type: 'warning', message: ['Military challenge won by 3 STR'] } },
                    [us, ' kneels their faction card'],
                    [
                        them,
                        ' uses ',
                        tyrion,
                        ' to choose and discard 1 card at random from the hand of ',
                        us,
                        ', then gains 2 power for their faction'
                    ]
                ];
                addMessage(state, lines[state.messages.length % lines.length]);
            }
        },
        chat: {
            label: 'Opponent chats',
            apply: (state) =>
                addMessage(state, [{ name: opponentOf(state), argType: 'player' }, ' good luck!'])
        }
    }
};

export const spectatorName = 'Watcher';

const longNames = [
    'WWWhiteWalkerWW',
    'Kingslayer_1999',
    'Melisandre-Asha',
    'MOQORRO_MCBRIDE',
    'Blackfyre_Mummy',
    'Ser_ArthurDayne'
];
export const withLongText = (state) => {
    const others = Object.values(state.players)
        .map((each) => each.name)
        .filter((name) => name !== fixtureUsername);
    let text = JSON.stringify(state);
    others.forEach((name, index) => {
        text = text.replace(new RegExp(`\\b${name}\\b`, 'g'), longNames[index % longNames.length]);
    });
    const long = JSON.parse(text);
    long.players[fixtureUsername].menuTitle =
        'Select a character from your discard pile to put into play, then choose a card in your hand to discard as its cost';
    return long;
};
