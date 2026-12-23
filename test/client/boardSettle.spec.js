import { layoutOf } from '../../client/Components/GameBoard/useBoardSettle.js';

const rect = (left, top) => ({ left, top, width: 64, height: 90 });

const boardOf = (count) => {
    let measured = 0;
    const cards = Array.from({ length: count }, (_, index) => ({
        getBoundingClientRect: () => {
            measured++;
            return rect(index * 70, 0);
        }
    }));
    return {
        area: {
            getBoundingClientRect: () => rect(0, 0),
            querySelectorAll: () => cards
        },
        cards,
        measured: () => measured
    };
};

describe('layoutOf', function () {
    it('measures only a sample of the cards on a crowded board', function () {
        const board = boardOf(60);

        layoutOf(board.area);

        expect(board.measured()).toBeLessThanOrEqual(9);
    });

    it('changes when the last card moves', function () {
        const board = boardOf(60);
        const before = layoutOf(board.area);
        board.cards[59].getBoundingClientRect = () => rect(5000, 0);

        expect(layoutOf(board.area)).not.toBe(before);
    });

    it('changes when a card is added', function () {
        expect(layoutOf(boardOf(60).area)).not.toBe(layoutOf(boardOf(61).area));
    });
});
