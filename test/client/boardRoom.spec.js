import { recallBoardRoom, rememberBoardRoom } from '../../client/Components/GameBoard/boardRoom.js';

describe('boardRoom', function () {
    const room = { width: 844, height: 390, safeArea: 21 };

    beforeEach(function () {
        const kept = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (key) => kept.get(key) ?? null,
            setItem: (key, value) => kept.set(key, value),
            removeItem: (key) => kept.delete(key)
        });
    });

    afterEach(function () {
        vi.unstubAllGlobals();
    });

    it('gives back the room for the same mode in a window clear of the safe areas', function () {
        rememberBoardRoom('short', room);
        expect(recallBoardRoom('short', { width: 750, height: 369 })).toEqual(room);
        expect(recallBoardRoom('narrow', { width: 750, height: 369 })).toBeNull();
    });

    it('does not give it back for another size of screen', function () {
        rememberBoardRoom('short', room);
        expect(recallBoardRoom('short', { width: 600, height: 369 })).toBeNull();
        expect(recallBoardRoom('short', { width: 844, height: 550 })).toBeNull();
    });

    it('forgets it once a board has no safe areas', function () {
        rememberBoardRoom('short', room);
        rememberBoardRoom('short', { ...room, safeArea: 0 });
        expect(recallBoardRoom('short', room)).toBeNull();
    });

    it('has none where storage is unavailable', function () {
        vi.stubGlobal('localStorage', undefined);
        rememberBoardRoom('short', room);
        expect(recallBoardRoom('short', room)).toBeNull();
    });
});
