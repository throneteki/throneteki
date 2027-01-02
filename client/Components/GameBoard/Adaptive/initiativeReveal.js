const coinTime = 800;
const tiedIn = 350;
const strikeIn = 700;
export const tieSettles = tiedIn + strikeIn;

export const initiativePlan = (result, from, tieFrom = null) => {
    const top = Math.max(...result.values.map((value) => value.initiative));
    const tied = result.initiativeTied
        ? result.values.filter((value) => value.initiative === top).map((value) => value.name)
        : [];
    if (tied.length === 0) {
        const decideAt = from + 400;
        return { tied, powerTied: [], decideAt, doneAt: decideAt + 350 };
    }
    if (result.choosing || result.chosenBy) {
        const seen = tieFrom !== null;
        const tiedAt = (seen ? tieFrom : from) + tiedIn;
        const strikeAt = tiedAt + strikeIn;
        const choiceAt = seen ? from : strikeAt + 250;
        const plan = { tied, powerTied: [], tiedAt, strikeAt, choiceAt };
        if (result.choosing) {
            return plan;
        }
        const decideAt = choiceAt + 400;
        return { ...plan, decideAt, doneAt: decideAt + 350 };
    }
    const tiedAt = from + tiedIn;
    const powerAt = tiedAt + 300;
    const tiedValues = result.values.filter((value) => tied.includes(value.name));
    const lowest = Math.min(...tiedValues.map((value) => value.power));
    const powerTied = result.powerTied
        ? tiedValues.filter((value) => value.power === lowest).map((value) => value.name)
        : [];
    const powerTiedAt = powerAt + 250;
    const strikeAt = powerTied.length > 0 ? powerTiedAt + 200 : undefined;
    const coinAt = strikeAt !== undefined ? strikeAt + 200 : undefined;
    const decideAt = coinAt !== undefined ? coinAt + coinTime + 50 : powerAt + 300;
    return {
        tied,
        powerTied,
        tiedAt,
        powerAt,
        powerTiedAt,
        strikeAt,
        coinAt,
        decideAt,
        doneAt: decideAt + 350
    };
};

// The server can send the result seconds after the plots, while it waits for interrupts to the reveal
export const initiativeStart = ({ turnedAt, openedAt, now }) =>
    Math.max(0, turnedAt - (now - openedAt));

export const plotsTurned = ({ round, players }) =>
    players.some((player) => player.firstPlayer) ? null : { round };

export const initiativeAwaited = ({ phase, turned, round, players }) =>
    phase === 'plot' &&
    !!turned &&
    round === turned.round &&
    !players.some((player) => player.firstPlayer);

export const plotsAgain = ({ phase, before, round, revealing, awaited, asked, queue }) => {
    if (phase !== 'plot' || !before || revealing) {
        return null;
    }
    const decided = round !== undefined && round !== before.initiativeRound;
    const answered = awaited && before.asked && !asked;
    const open = queue.some((overlay) => overlay.minor === 'plots' && !overlay.closing);
    if (open || (!decided && !answered)) {
        return null;
    }
    return {
        key: decided ? `initiative:${round}` : `answered:${Date.now()}`,
        minor: 'plots',
        again: true,
        initiativeBefore: before.initiativeRound
    };
};
