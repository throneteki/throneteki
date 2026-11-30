import { formatTime, secondsLeft } from '../../client/Components/GameBoard/clockTime.js';

describe('clockTime', function () {
    it('formats hours only when there are some, or they are asked for', function () {
        expect(formatTime(0)).toBe('00:00');
        expect(formatTime(754)).toBe('12:34');
        expect(formatTime(5400)).toBe('1:30:00');
        expect(formatTime(754, true)).toBe('0:12:34');
    });

    it('only reads zero once nothing is left', function () {
        expect(secondsLeft(1001)).toBe(2);
        expect(secondsLeft(1)).toBe(1);
        expect(secondsLeft(0)).toBe(0);
    });
});
