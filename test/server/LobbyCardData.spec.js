import EventEmitter from 'events';
import Lobby from '../../server/lobby.js';

describe('lobby card data for game nodes', function () {
    beforeEach(async function () {
        this.router = { on: vi.fn(), sendCommand: vi.fn() };
        this.deckService = Object.assign(new EventEmitter(), {
            init: vi.fn(),
            cards: { '01001': { code: '01001', type: 'plot' } },
            packs: [{ code: 'Core' }],
            hasCardData() {
                return !!this.cards && !!this.packs;
            }
        });
        this.cardService = {
            getAllCards: vi.fn().mockResolvedValue({ '01001': { code: '01001', type: 'plot' } }),
            getTitleCards: vi.fn().mockResolvedValue({}),
            getAllPacks: vi.fn().mockResolvedValue([{ code: 'Core' }]),
            getRestrictedList: vi.fn().mockResolvedValue([{ name: 'RL' }])
        };

        this.createLobby = () =>
            new Lobby(
                {},
                {
                    io: { use: vi.fn(), on: vi.fn() },
                    messageService: { on: vi.fn() },
                    cardService: this.cardService,
                    deckService: this.deckService,
                    eventService: { init: vi.fn() },
                    userService: { on: vi.fn() },
                    router: this.router,
                    config: {}
                }
            );
        this.lobby = this.createLobby();
        await this.lobby.init();
    });

    function cardDataSent(router, channel) {
        return router.sendCommand.mock.calls
            .filter(([sentTo, command]) => sentTo === channel && command === 'CARDDATA')
            .map(([, , data]) => data);
    }

    it('sends card data to a node when it starts', async function () {
        this.lobby.onWorkerStarted('node1');
        await vi.waitFor(() => expect(cardDataSent(this.router, 'node1')).toHaveLength(1));

        expect(cardDataSent(this.router, 'node1')[0].restrictedListData).toEqual([{ name: 'RL' }]);
    });

    it('sends a starting node its card data before the router can send it a game', function () {
        this.lobby.onWorkerStarted('node1');

        const [data] = cardDataSent(this.router, 'node1');
        expect(data.cardData).toBe(this.deckService.cards);
        expect(data.packData).toBe(this.deckService.packs);
        expect(data.restrictedListData).toEqual([{ name: 'RL' }]);
    });

    it("sends a starting node the lobby's cards without querying the database", function () {
        this.lobby.onWorkerStarted('node1');

        expect(this.cardService.getAllCards).not.toHaveBeenCalled();
        expect(this.cardService.getAllPacks).not.toHaveBeenCalled();
    });

    describe('when a node starts before the lobby has loaded card data', function () {
        beforeEach(async function () {
            this.router.sendCommand.mockClear();
            this.deckService.cards = undefined;
            this.deckService.init = vi.fn(async () => {
                this.deckService.cards = { '01001': { code: '01001', type: 'plot' } };
            });
            this.lobby = this.createLobby();

            this.lobby.onWorkerStarted('node1');
        });

        it('sends the node nothing yet', function () {
            expect(cardDataSent(this.router, 'node1')).toHaveLength(0);
        });

        it('sends the node its card data once it has loaded', async function () {
            await this.lobby.init();

            const [data] = cardDataSent(this.router, 'node1');
            expect(data.cardData).toBe(this.deckService.cards);
            expect(data.restrictedListData).toEqual([{ name: 'RL' }]);
        });
    });

    describe('when the deck service reloads card data', function () {
        beforeEach(async function () {
            this.lobby.onWorkerStarted('node1');
            await vi.waitFor(() => expect(cardDataSent(this.router, 'node1')).toHaveLength(1));

            this.deckService.cards = {
                '01001': { code: '01001', type: 'plot' },
                27040: { code: '27040', type: 'agenda' },
                '01206': { code: '01206', type: 'title' }
            };
            this.deckService.packs = [{ code: 'Core' }, { code: 'WGYK' }];
            this.deckService.emit('cardDataReloaded');
        });

        it('sends the new card data to every node at once', function () {
            const [data] = cardDataSent(this.router, 'allnodes');

            expect(data.cardData).toBe(this.deckService.cards);
            expect(data.packData).toEqual([{ code: 'Core' }, { code: 'WGYK' }]);
            expect(Object.keys(data.titleCardData)).toEqual(['01206']);
            expect(data.restrictedListData).toEqual([{ name: 'RL' }]);
        });
    });
});
