import GameServer from '../../server/gamenode/gameserver.js';

describe('typing in game chat', function () {
    beforeEach(function () {
        this.setupTest({
            player1: { inPlay: ['Winterfell Steward'] },
            player2: { inPlay: ['Eddard Stark (Core)'] }
        });

        this.server = Object.assign(Object.create(GameServer.prototype), {
            games: { [this.game.id]: this.game }
        });

        this.connect = (wrapper) => {
            const sent = [];
            wrapper.player.socket = {
                user: { username: wrapper.player.name },
                send: (message, payload) => sent.push({ message, payload })
            };
            return sent;
        };

        this.sent1 = this.connect(this.player1);
        this.sent2 = this.connect(this.player2);
        this.typing = (sent) => sent.filter(({ message }) => message === 'typing');
    });

    it('tells the other players who is typing', function () {
        this.server.onTyping(this.player1.player.socket);

        expect(this.typing(this.sent2)).toEqual([
            { message: 'typing', payload: this.player1.player.name }
        ]);
        expect(this.typing(this.sent1)).toEqual([]);
    });

    it('passes on at most one note a second from each player', function () {
        this.server.onTyping(this.player1.player.socket);
        this.server.onTyping(this.player1.player.socket);

        expect(this.typing(this.sent2)).toHaveLength(1);
    });

    it('does not tell a player who has left', function () {
        this.player2.player.left = true;
        this.server.onTyping(this.player1.player.socket);

        expect(this.typing(this.sent2)).toEqual([]);
    });
});
