import {
    initiativeAwaited,
    initiativePlan,
    initiativeStart,
    plotsAgain,
    plotsTurned
} from '../../client/Components/GameBoard/Adaptive/initiativeReveal.js';

const turnedAt = 1220;
const openedAt = 10000;

describe('initiativeStart', function () {
    it('waits for the plots to turn when the result comes with them', function () {
        expect(initiativeStart({ turnedAt, openedAt, now: openedAt })).toBe(turnedAt);
    });

    it('waits only for what is left of the turn when the result comes during it', function () {
        expect(initiativeStart({ turnedAt, openedAt, now: openedAt + 1000 })).toBe(220);
    });

    it('does not wait when the result comes after the plots have turned', function () {
        expect(initiativeStart({ turnedAt, openedAt, now: openedAt + 3500 })).toBe(0);
    });
});

describe('plotsAgain', function () {
    const plots = { key: 'plots:a|b', minor: 'plots' };
    const ends = { key: 'round:1', minor: 'round' };
    const arriving = {
        phase: 'plot',
        before: { initiativeRound: 1, asked: false },
        round: 2,
        awaited: false,
        asked: false,
        queue: []
    };
    const again = { key: 'initiative:2', minor: 'plots', again: true, initiativeBefore: 1 };

    it('shows the plots again for a result that comes once their overlay has closed', function () {
        expect(plotsAgain(arriving)).toEqual(again);
    });

    it('shows the first round of the game, which has no result before it', function () {
        expect(
            plotsAgain({ ...arriving, before: { initiativeRound: undefined }, round: 1 })
        ).toMatchObject({ key: 'initiative:1', initiativeBefore: undefined });
    });

    it('shows a result that comes while the plots overlay is closing', function () {
        expect(plotsAgain({ ...arriving, queue: [{ ...plots, closing: true }] })).toEqual(again);
    });

    it('leaves the result to a plots overlay that is open', function () {
        expect(plotsAgain({ ...arriving, queue: [plots] })).toBeNull();
    });

    it('leaves the result to the plots overlay when both come at once', function () {
        expect(plotsAgain({ ...arriving, revealing: true })).toBeNull();
    });

    it('leaves the result to a plots overlay waiting behind one that is closing', function () {
        expect(plotsAgain({ ...arriving, queue: [{ ...ends, closing: true }, plots] })).toBeNull();
    });

    it('shows nothing for a result already there when the board loads', function () {
        expect(plotsAgain({ ...arriving, before: null })).toBeNull();
    });

    it('shows nothing for a result first seen after the plot phase', function () {
        expect(plotsAgain({ ...arriving, phase: 'challenge' })).toBeNull();
    });

    it('shows nothing while the result is unchanged', function () {
        expect(plotsAgain({ ...arriving, round: 1 })).toBeNull();
    });

    it('shows nothing while there is no result', function () {
        expect(plotsAgain({ ...arriving, round: undefined })).toBeNull();
    });

    describe('once the player has answered an interrupt', function () {
        const passed = {
            ...arriving,
            before: { initiativeRound: 1, asked: true },
            round: 1,
            awaited: true
        };

        it('goes back to the plots while initiative is still awaited', function () {
            expect(plotsAgain(passed)).toMatchObject({
                minor: 'plots',
                again: true,
                initiativeBefore: 1
            });
        });

        it('shows nothing while the player is still asked', function () {
            expect(plotsAgain({ ...passed, asked: true })).toBeNull();
        });

        it('shows nothing when initiative is not awaited', function () {
            expect(plotsAgain({ ...passed, awaited: false })).toBeNull();
        });

        it('stays with the plots overlay when it has not closed yet', function () {
            expect(plotsAgain({ ...passed, queue: [plots] })).toBeNull();
        });
    });
});

describe('initiativeAwaited', function () {
    const turned = {
        phase: 'plot',
        turned: plotsTurned({ round: 1, players: [{ firstPlayer: false }] }),
        round: 1,
        players: [{ firstPlayer: false }, { firstPlayer: false }]
    };

    it('waits once the plots have turned', function () {
        expect(initiativeAwaited(turned)).toBe(true);
    });

    it('waits in the first round, which has no result before it', function () {
        expect(
            initiativeAwaited({ ...turned, turned: { round: undefined }, round: undefined })
        ).toBe(true);
    });

    it('does not wait while plots are being chosen', function () {
        expect(initiativeAwaited({ ...turned, turned: null })).toBe(false);
    });

    it('stops when the result comes', function () {
        expect(initiativeAwaited({ ...turned, round: 2 })).toBe(false);
    });

    it('does not wait for a plot revealed after the first player is known', function () {
        expect(
            initiativeAwaited({
                ...turned,
                players: [{ firstPlayer: true }, { firstPlayer: false }]
            })
        ).toBe(false);
    });

    it('does not wait while the next plots are chosen after a late extra reveal', function () {
        const turned = plotsTurned({
            round: 2,
            players: [{ firstPlayer: true }, { firstPlayer: false }]
        });
        expect(
            initiativeAwaited({
                phase: 'plot',
                turned,
                round: 2,
                players: [{ firstPlayer: false }, { firstPlayer: false }]
            })
        ).toBe(false);
    });

    it('stops when the plot phase ends', function () {
        expect(initiativeAwaited({ ...turned, phase: 'draw' })).toBe(false);
    });
});

describe('initiativePlan', function () {
    const tie = {
        values: [
            { name: 'a', initiative: 4, power: 2 },
            { name: 'b', initiative: 4, power: 2 },
            { name: 'c', initiative: 1, power: 0 }
        ],
        initiativeTied: true
    };

    it('strikes out the usual tie-break and stops there while a player is choosing', function () {
        const plan = initiativePlan({ ...tie, choosing: true }, 0);
        expect(plan.tied).toEqual(['a', 'b']);
        expect(plan.tiedAt).toBeLessThan(plan.strikeAt);
        expect(plan.strikeAt).toBeLessThan(plan.choiceAt);
        expect(plan.decideAt).toBeUndefined();
        expect(plan.powerAt).toBeUndefined();
    });

    it('leaves the tie as it was shown once the player has chosen', function () {
        const shown = initiativePlan({ ...tie, choosing: true }, 200);
        const chosen = initiativePlan({ ...tie, chosenBy: 'b', powerTied: false }, 0, 200);
        expect(chosen).toMatchObject({ tiedAt: shown.tiedAt, strikeAt: shown.strikeAt });
        expect(chosen.choiceAt).toBe(0);
        expect(chosen.decideAt).toBeGreaterThan(0);
        expect(chosen.coinAt).toBeUndefined();
    });

    it('plays the whole tie for a choice that was not seen being made', function () {
        const plan = initiativePlan({ ...tie, chosenBy: 'b', powerTied: false }, 0);
        expect(plan.strikeAt).toBeLessThan(plan.choiceAt);
        expect(plan.choiceAt).toBeLessThan(plan.decideAt);
    });

    it('starts from the time it is given', function () {
        const result = {
            values: [
                { name: 'a', initiative: 5, power: 0 },
                { name: 'b', initiative: 3, power: 0 }
            ],
            initiativeTied: false,
            powerTied: false
        };
        expect(initiativePlan(result, 0)).toMatchObject({ decideAt: 400, doneAt: 750 });
    });
});
