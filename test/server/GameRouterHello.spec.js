vi.mock('../../server/redisClient.js', () => ({
    createRedisClient: () => ({
        subscribe: () => Promise.resolve(),
        on: vi.fn(),
        publish: () => Promise.resolve()
    })
}));

vi.mock('../../server/services/ServiceFactory.js', () => ({
    default: {
        configService: () => ({ getValue: () => 'test' }),
        gameService: () => ({ update: vi.fn(), create: vi.fn() }),
        problemReportService: () => ({ deleteExpired: () => Promise.resolve() })
    }
}));

vi.mock('../../server/log.js', () => ({
    default: { warn: vi.fn(), error: vi.fn(), info: vi.fn() }
}));

describe('game router hello', function () {
    beforeEach(async function () {
        vi.useFakeTimers();
        // Specs share modules (isolate: false), so another spec may already have loaded the real router
        vi.resetModules();
        const { default: GameRouter } = await import('../../server/gamerouter.js');
        this.router = new GameRouter();
        this.hello = () =>
            this.router.onMessage(
                'test:nodemessage',
                JSON.stringify({
                    command: 'HELLO',
                    identity: 'node1',
                    arg: { maxGames: 10, version: 'v1', games: [] }
                })
            );
        this.status = () => this.router.getNodeStatus().find((node) => node.name === 'node1');
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it('registers a new node as active', function () {
        this.hello();

        expect(this.status().status).toBe('active');
    });

    it('keeps a disabled node disabled when it says hello again', function () {
        this.hello();
        this.router.disableNode('node1');

        this.hello();

        expect(this.status().status).toBe('disabled');
        expect(this.router.getNextAvailableGameNode()).toBeUndefined();
    });

    it('keeps an enabled node enabled when it says hello again', function () {
        this.hello();
        this.router.disableNode('node1');
        this.router.enableNode('node1');

        this.hello();

        expect(this.status().status).toBe('active');
        expect(this.router.getNextAvailableGameNode().identity).toBe('node1');
    });
});
