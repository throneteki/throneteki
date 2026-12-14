// Sample data for working on the site's look in development: open /play?mock=1 (or ?mock=pending,
// /nodes?mock=1). /play?mock=2 is the game board (MockBoard.jsx). Only the local view changes. Callers
// check import.meta.env.DEV first so none of this reaches a production build.
const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000).toISOString();

const player = (name, seatNo, extra = {}) => ({
    name,
    id: `p-${name}`,
    seatNo,
    owner: seatNo === 1,
    role: 'user',
    ...extra
});

const players = (...list) => Object.fromEntries(list.map((p) => [p.name, p]));

const game = (overrides) => ({
    allowSpectators: true,
    createdAt: minutesAgo(5),
    event: null,
    full: false,
    gameFormat: 'joust',
    gamePrivate: false,
    gameType: 'casual',
    gameVariant: 'standard',
    maxPlayers: 2,
    needsPassword: false,
    node: 'node1',
    showHand: false,
    spectators: [],
    started: false,
    useChessClocks: false,
    useGameTimeLimit: false,
    ...overrides
});

export const createMockLobbyGames = () => [
    game({
        id: 'mock-1',
        name: 'Quick casual game',
        createdAt: minutesAgo(2),
        players: players(player('Ser_Pounce', 1))
    }),
    game({
        id: 'mock-2',
        name: 'Store champs practice, bring your best',
        gameType: 'competitive',
        createdAt: minutesAgo(6),
        needsPassword: true,
        useChessClocks: true,
        players: players(player('Lady_Stoneheart', 1))
    }),
    game({
        id: 'mock-3',
        name: 'New player, please be patient',
        gameType: 'beginner',
        createdAt: minutesAgo(11),
        players: players(player('greenseer', 1))
    }),
    game({
        id: 'mock-4',
        name: 'Melee night',
        gameFormat: 'melee',
        maxPlayers: 4,
        createdAt: minutesAgo(14),
        event: { _id: 'e1', name: 'Melee Monday' },
        players: players(player('Brienne_of_Tarth', 1), player('Varys', 2))
    }),
    game({
        id: 'mock-5',
        name: 'Tower of Joy draft',
        gameFormat: 'draft',
        gameVariant: 'towerofjoy',
        createdAt: minutesAgo(3),
        players: players(player('Hot_Pie', 1))
    }),
    game({
        id: 'mock-6',
        name: 'Waiting for deck selection',
        createdAt: minutesAgo(1),
        full: true,
        players: players(player('Podrick', 1), player('Bronn', 2))
    }),
    game({
        id: 'mock-7',
        name: 'Round 3, table 1',
        gameType: 'competitive',
        started: true,
        full: true,
        createdAt: minutesAgo(38),
        event: { _id: 'e2', name: 'Winter Kingdoms 2026' },
        useGameTimeLimit: true,
        showHand: false,
        spectators: [
            { id: 's1', name: 'watcher1' },
            { id: 's2', name: 'watcher2' }
        ],
        players: players(
            player('Kingslayer', 1, { faction: 'lannister', agendas: ['01027'] }),
            player('Maester_Aemon', 2, { faction: 'thenightswatch', agendas: ['04037'] })
        )
    }),
    game({
        id: 'mock-8',
        name: 'Casual joust',
        started: true,
        full: true,
        createdAt: minutesAgo(22),
        showHand: true,
        spectators: [{ id: 's3', name: 'watcher3' }],
        players: players(
            player('Ser_Pounce', 1, { faction: 'stark', agendas: ['06018', '01199', '01200'] }),
            player('Arya_Underfoot', 2, { faction: 'greyjoy', agendas: ['02060'] })
        )
    }),
    game({
        id: 'mock-9',
        name: 'Melee with friends',
        gameFormat: 'melee',
        maxPlayers: 4,
        started: true,
        full: true,
        createdAt: minutesAgo(71),
        node: 'node2',
        players: players(
            player('Varys', 1, { faction: 'martell', agendas: ['01027'] }),
            player('Littlefinger', 2, { faction: 'tyrell', agendas: ['04037'] }),
            player('Davos', 3, { faction: 'baratheon', agendas: ['01198'] }),
            player('Missandei', 4, { faction: 'targaryen', agendas: ['12045'] })
        )
    }),
    game({
        id: 'mock-10',
        name: 'Testing a new deck',
        started: true,
        full: true,
        allowSpectators: false,
        createdAt: minutesAgo(104),
        node: 'node2',
        useChessClocks: true,
        players: players(
            player('Hodor', 1, { faction: 'stark', agendas: ['01027'] }),
            player('Ygritte', 2, { faction: 'thenightswatch' })
        )
    })
];

const chat = (name, text, minutes) => ({
    date: minutesAgo(minutes),
    message: [{ name, argType: 'player', role: 'user' }, ' ', text]
});

export const createMockPendingGame = (username = 'designreview') =>
    game({
        id: 'mock-pending',
        name: 'Store champs practice, bring your best',
        gameType: 'competitive',
        owner: username,
        createdAt: minutesAgo(4),
        restrictedList: { _id: 'rl1', name: 'Redesigned Joust v2.1' },
        spectators: [{ id: 's1', name: 'watcher1' }],
        players: players(
            player(username, 1, {
                deck: {
                    selected: true,
                    name: 'Winter Is Coming',
                    status: {
                        format: 'joust',
                        variant: 'standard',
                        legality: '2.1',
                        basicRules: true,
                        valid: true,
                        noUnreleasedCards: true,
                        extendedStatus: []
                    }
                }
            }),
            player('Lady_Stoneheart', 2, {
                deck: {
                    selected: true,
                    status: {
                        format: 'joust',
                        variant: 'standard',
                        legality: '2.1',
                        basicRules: true,
                        valid: true,
                        noUnreleasedCards: true,
                        extendedStatus: []
                    }
                }
            })
        ),
        messages: [
            chat('Lady_Stoneheart', 'hi, give me a minute to pick a deck', 2),
            chat(username, 'no rush', 1)
        ]
    });

const lobbyUser = (username, role = 'user') => ({ username, role });

const lobbyMessage = (id, user, minutes, message, extra = {}) => ({
    _id: `m${id}`,
    user,
    time: minutesAgo(minutes),
    message,
    ...extra
});

export const createMockLobbyUsers = () =>
    ['Ser_Pounce', 'Lady_Stoneheart', 'Varys', 'greenseer', 'Hot_Pie', 'Bronn', 'designreview'].map(
        (name) => ({ name })
    );

export const createMockMotd = () => ({
    motdType: 'info',
    message:
        'Winter Kingdoms 2026 starts on Saturday. Sign up on the event page and check your deck is legal before the first round.'
});

export const createMockLobbyMessages = () => {
    const pounce = lobbyUser('Ser_Pounce', 'supporter');
    const stoneheart = lobbyUser('Lady_Stoneheart');
    const varys = lobbyUser('Varys', 'contributor');
    const greenseer = lobbyUser('greenseer');
    const admin = lobbyUser('sampleadmin', 'admin');
    const me = lobbyUser('designreview');

    return [
        lobbyMessage(1, varys, 26 * 60, 'Anyone fancy a melee tonight? Need two more.'),
        lobbyMessage(2, varys, 26 * 60 - 1, 'Casual, no clocks.'),
        lobbyMessage(3, greenseer, 25 * 60, 'I can play after 9'),
        lobbyMessage(
            4,
            admin,
            95,
            'New cards from the latest pack are in. Report anything odd on GitHub: https://github.com/throneteki/throneteki/issues'
        ),
        lobbyMessage(5, pounce, 41, 'gg Lady_Stoneheart, that Rains turn was brutal'),
        lobbyMessage(6, stoneheart, 39, 'ha, thanks. your Arya kept me honest'),
        lobbyMessage(7, stoneheart, 38, 'rematch later?'),
        lobbyMessage(8, me, 22, 'Looking for a joust, competitive, Redesigned list'),
        lobbyMessage(9, me, 21, 'game is up as "Store champs practice"'),
        lobbyMessage(10, pounce, 12, 'designreview I will join in 5'),
        lobbyMessage(11, greenseer, 6, 'spam spam spam', {
            deleted: true,
            deletedBy: 'sampleadmin'
        }),
        lobbyMessage(12, varys, 2, 'Is Fealty still the best agenda for Stark?'),
        lobbyMessage(13, varys, 1, 'asking for a friend')
    ];
};

export const createMockNodes = () => [
    { name: 'node1', numGames: 41, status: 'active', version: '2026-11-17.3' },
    { name: 'node2', numGames: 38, status: 'active', version: '2026-11-17.3' },
    { name: 'node3', numGames: 6, status: 'draining', version: '2026-11-10.1' },
    { name: 'node4', numGames: 0, status: 'disabled', version: '2026-11-17.3' }
];

export const isMockMode = (mode = '1') =>
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mock') === mode;

export const isDevMock = () => import.meta.env.DEV && isMockMode();

export const mockSearch = (search = '') =>
    isDevMock() ? `${search ? `${search}&` : '?'}mock=1` : search;

const placeholderArt = (title, hue, isLandscape) => {
    const [width, height] = isLandscape ? [419, 304] : [304, 419];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 38%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360} 60% 16%)"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="10" y="10" width="${width - 20}" height="${height - 20}" fill="none" stroke="#e8c872" stroke-width="3" opacity=".6"/><text x="50%" y="46%" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="#f3e6bf">${title}</text><text x="50%" y="56%" text-anchor="middle" font-family="Georgia,serif" font-size="14" fill="#f3e6bf" opacity=".7">placeholder art</text></svg>`;

    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const mockArt = (id, card, hue, occasion, details = {}) => ({
    _id: `mock-${id}`,
    status: 'redeemed',
    inUse: false,
    redeemedAt: '2026-10-01T12:00:00.000Z',
    publicId: placeholderArt(occasion, hue, card.cardType === 'plot'),
    occasion,
    ...card,
    ...details
});

const MockCards = {
    doran: {
        cardCode: '23007',
        cardName: 'Doran Martell',
        cardType: 'character',
        faction: 'martell'
    },
    axe: {
        cardCode: '01077',
        cardName: 'Throwing Axe',
        cardType: 'attachment',
        faction: 'greyjoy'
    },
    stormsEnd: {
        cardCode: '06008',
        cardName: "Storm's End",
        cardType: 'location',
        faction: 'baratheon'
    },
    fools: {
        cardCode: '06004',
        cardName: 'All Men Are Fools',
        cardType: 'event',
        faction: 'tyrell'
    },
    wardens: {
        cardCode: '02062',
        cardName: 'Wardens of the North',
        cardType: 'plot',
        faction: 'stark'
    },
    alliance: { cardCode: '06018', cardName: 'Alliance', cardType: 'agenda', faction: 'neutral' },
    elite: {
        cardCode: '06013',
        cardName: 'Ghiscari Elite',
        cardType: 'character',
        faction: 'targaryen'
    },
    carpenter: {
        cardCode: '06005',
        cardName: 'Eastwatch Carpenter',
        cardType: 'character',
        faction: 'thenightswatch'
    },
    castamere: {
        cardCode: '25006',
        cardName: 'Castamere',
        cardType: 'location',
        faction: 'lannister'
    },
    stark: { cardCode: 'stark', cardName: 'House Stark', cardType: 'faction', faction: 'stark' }
};

export const createMockAltArtCollection = () => ({
    owned: [
        mockArt('doran-1', MockCards.doran, 20, 'Worlds 2026', {
            inUse: true,
            description: 'Painted for the finals table',
            artist: 'A. Painter'
        }),
        mockArt('doran-2', MockCards.doran, 200, 'Patreon thank-you, 2026'),
        mockArt('axe-1', MockCards.axe, 160, 'Winter Tour 2026', { inUse: true }),
        mockArt('storms-1', MockCards.stormsEnd, 45, 'Regional champion, 2026', {
            description: 'Awarded to regional winners',
            artist: 'B. Illustrator'
        }),
        mockArt('fools-1', MockCards.fools, 320, 'Community art contest', {
            inUse: true,
            artist: 'C. Sketch'
        }),
        mockArt('wardens-1', MockCards.wardens, 215, 'Worlds 2026', { inUse: true }),
        mockArt('wardens-2', MockCards.wardens, 95, 'Winter Tour 2026'),
        mockArt('wardens-3', MockCards.wardens, 280, 'Patreon thank-you, 2026', {
            description:
                'A long description that wraps onto a second line, so the picker can be checked with real text'
        }),
        mockArt('alliance-1', MockCards.alliance, 350, 'Bug hunter', {
            description: 'For reporting a rules bug'
        }),
        mockArt('elite-1', MockCards.elite, 5, 'Worlds 2026'),
        mockArt('carpenter-1', MockCards.carpenter, 190, 'Winter Tour 2026', { inUse: true }),
        mockArt('castamere-1', MockCards.castamere, 340, 'Regional champion, 2026'),
        mockArt('stark-1', MockCards.stark, 230, 'Founders', { inUse: true })
    ],
    pending: [
        mockArt('pending-1', MockCards.doran, 130, 'Patreon thank-you, 2026', {
            status: 'pending',
            expiresAt: '2026-12-31T23:59:59.000Z'
        }),
        mockArt('pending-2', MockCards.elite, 70, 'Winter Tour 2026', { status: 'pending' })
    ]
});

const mockSendableArt = {
    ...mockArt('launch', MockCards.stark, 230, 'Alt Arts launch, 2026', {
        status: 'active',
        description: 'A thank-you to every player'
    }),
    _id: 'mock-launch'
};

export const createMockSendableArts = () => [mockSendableArt];

export const createMockAccounts = (count) =>
    Array.from({ length: count }, (_, index) => ({
        userId: String(index + 1),
        username: `player${String(index + 1).padStart(4, '0')}`,
        verified: true
    }));

const MockSendBatchSize = 250;

const mockSend = (id, overrides) => ({
    _id: id,
    altArtId: mockSendableArt._id,
    cardName: mockSendableArt.cardName,
    occasion: mockSendableArt.occasion,
    status: 'running',
    error: null,
    total: 0,
    processed: 0,
    sent: 0,
    emailsTotal: 0,
    emailsSent: 0,
    emailsFailed: 0,
    sentBy: 'designreview',
    createdAt: new Date().toISOString(),
    finishedAt: null,
    ...overrides
});

export const createMockSends = () => [
    mockSend('mock-send-running', { total: 3214, processed: 750, sent: 750 }),
    mockSend('mock-send-failed', {
        status: 'failed',
        total: 1200,
        processed: 500,
        sent: 500,
        emailsTotal: 485,
        emailsSent: 470,
        emailsFailed: 15,
        createdAt: '2026-12-13T09:12:00.000Z'
    }),
    mockSend('mock-send-done', {
        status: 'done',
        total: 48,
        processed: 48,
        sent: 48,
        emailsTotal: 45,
        emailsSent: 45,
        createdAt: '2026-12-12T18:40:00.000Z',
        finishedAt: '2026-12-12T18:40:03.000Z'
    })
];

export const advanceMockSend = (send, seconds) => {
    if (send.status === 'failed') {
        return send;
    }

    const next = { ...send };
    if (next.processed < next.total) {
        const batch = Math.min(MockSendBatchSize, next.total - next.processed);
        next.processed += batch;
        next.sent += batch;
        next.emailsTotal += Math.round(batch * 0.97);
        if (next.processed === next.total) {
            next.status = 'done';
            next.finishedAt = new Date().toISOString();
        }
    }

    next.emailsSent = Math.min(
        next.emailsTotal - next.emailsFailed,
        next.emailsSent + 10 * seconds
    );

    return next;
};

export const createMockSend = (id, count, message) => mockSend(id, { total: count, message });

export const createMockSendHistory = () => [
    ...createMockSends(),
    ...Array.from({ length: 22 }, (_, index) =>
        mockSend(`mock-send-old-${index}`, {
            status: 'done',
            total: 10 + index * 7,
            processed: 10 + index * 7,
            sent: 10 + index * 7,
            emailsTotal: 9 + index * 7,
            emailsSent: 9 + index * 7,
            createdAt: new Date(Date.UTC(2026, 10, 30 - index, 12)).toISOString(),
            finishedAt: new Date(Date.UTC(2026, 10, 30 - index, 12, 1)).toISOString()
        })
    )
];
