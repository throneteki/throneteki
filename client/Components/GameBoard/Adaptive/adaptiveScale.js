import { rowTypeOf } from '../leftBehind';
import { desktopInterfaceFit } from '../../../hud';

const thresholds = { narrowAspect: 0.9, narrowWidth: 900, shortHeight: 560 };
const hysteresis = { aspect: 0.05, px: 40 };

const isNarrow = ({ width, height }, slack) =>
    width / height < thresholds.narrowAspect + slack * hysteresis.aspect &&
    width < thresholds.narrowWidth + slack * hysteresis.px;
const isShort = ({ width, height }, slack) =>
    width >= height && height < thresholds.shortHeight + slack * hysteresis.px;
const modeTests = { narrow: isNarrow, short: isShort };

// A board near a boundary keeps the mode it has, so resizing across the line does not flip it back and forth
export const classifyLayout = (size, previous) => {
    if (!size?.width || !size?.height) {
        return previous ?? 'wide';
    }
    if (modeTests[previous]?.(size, 1)) {
        return previous;
    }

    const slack = previous ? -1 : 0;
    if (isNarrow(size, slack)) {
        return 'narrow';
    }
    if (isShort(size, slack)) {
        return 'short';
    }
    return 'wide';
};

const kneeledWidth = 5.6 / 4;

export const widestRowUnits = (players) => {
    let widest = 0;
    for (const player of players || []) {
        const rows = {};
        for (const card of player?.cardPiles?.cardsInPlay || []) {
            const row = rowTypeOf(card);
            rows[row] = (rows[row] || 0) + (card.kneeled ? kneeledWidth : 1);
        }
        widest = Math.max(widest, ...Object.values(rows));
    }
    return widest;
};

const optionalPiles = [
    { units: 1.5, holds: (player) => player?.cardPiles?.shadows?.length > 0 },
    { units: 1.4, holds: (player) => player?.cardPiles?.outOfGamePile?.length > 0 },
    { units: 1, holds: (player) => !!player?.title },
    { units: 0.35, holds: (player) => player?.agendas?.length > 1 }
];

export const stripExtraUnits = (players) =>
    Math.max(
        0,
        ...(players || []).map((player) =>
            optionalPiles.reduce((sum, pile) => sum + (pile.holds(player) ? pile.units : 0), 0)
        )
    );

const card = { width: 4, height: 5.6 };
const cardPeek = 0.1;
const maxRowsExtra = 1;
// Room kept for stacks whether or not there are any, so the first duplicates and attachments don't resize the cards
const minRowsExtra = 0.4;

const stackedUnder = (card) =>
    (card.attachments?.length || 0) + (card.childCards?.length > 0 && card.type !== 'agenda');

// In card heights, what the rows of the two fullest boards take beyond a card each
export const rowsExtraHeight = (players) => {
    const extras = (players || []).map((player) => {
        const rows = {};
        for (const inPlay of player?.cardPiles?.cardsInPlay || []) {
            const row = (rows[rowTypeOf(inPlay)] ??= { dupes: 0, under: 0 });
            row.dupes = Math.max(row.dupes, inPlay.dupes?.length || 0);
            row.under = Math.max(row.under, stackedUnder(inPlay));
        }
        return (
            Object.values(rows).reduce((sum, row) => sum + row.dupes + row.under, 0) * cardPeek +
            (rows.other ? 1 : 0)
        );
    });
    return extras
        .sort((a, b) => b - a)
        .slice(0, 2)
        .reduce((sum, extra) => sum + extra, 0);
};
const gapRem = 0.375;
const attachmentAllowance = 0.1;

// Per mode: rows (card heights), strips (card widths at pile scale, before stripExtraUnits), chrome (rem, at the
// interface's size) and fixedHeight (rem, at any scale: margins, gaps, padding and lines). Keep these in step with
// AdaptiveGameBoardLayout's spacing, as too little room makes the board scroll. Cards grow to fill the room up to max,
// and shrink for a wide row only to min before the row overlaps instead.
const layoutBudgets = {
    narrow: {
        pileRatio: 0.7,
        handRatio: 1.1,
        min: 0.85,
        max: 1.8,
        pileMin: 0.7,
        pileCap: 0.75,
        // Piles give way to the cards in play on a low board
        pileOfCard: 0.85,
        ourStripLess: 3,
        contentRows: true,
        // Both strips have a hand, drawn two cards wide at least, and there is no tray, nor buttons in the prompt
        spectating: { pileMin: 0.5, ourStripLess: 1, hand: 0, chromeHeight: 8.875 },
        rows: { play: 4, pile: 2, hand: 1 },
        stripUnits: 9.5,
        // Two stats bars (2.3125 each) and the docked prompt (6.25)
        chrome: { width: 1, height: 10.875 },
        fixedHeight: 5.75,
        // With the rows' spacing halved (--board-pad), on a board too low for its cards to reach min without
        tightFixedHeight: 3.5
    },
    short: {
        pileRatio: 1,
        handRatio: 1,
        min: 0.7,
        max: 1.6,
        rows: { play: 2, pile: 2, hand: 0 },
        stripLift: 0.75,
        stripUnits: 0,
        chrome: { width: 15, height: 0 },
        fixedHeight: 3.25,
        // The safe areas pad the board itself, not its zoomed bars
        zoomsSafeArea: false
    },
    wide: {
        pilesAtCardSize: true,
        pileRatio: 1,
        handRatio: 1,
        fill: 0.9,
        min: 0.8,
        max: 1.5,
        rows: { play: 4, pile: 2, hand: 0 },
        stripUnits: 0,
        chrome: { width: 2, height: 4 },
        fixedHeight: 4.25
    }
};

const scaleStep = 0.05;
const absoluteMin = 0.3;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const toStep = (value) => Math.round(Math.floor(value / scaleStep + 1e-9) * scaleStep * 100) / 100;

const fitScales = (
    {
        mode,
        width,
        height,
        rem = 16,
        widestRow = 0,
        cardsSize = 1,
        stripExtra = 0,
        interfaceScale = 1,
        safeArea = 0,
        rowsExtra,
        spectating = false,
        tight = false
    },
    pileCap
) => {
    const budget = layoutBudgets[mode] || layoutBudgets.wide;
    const watching = spectating ? budget.spectating : undefined;
    const cardWidth = card.width * rem;
    const cardHeight = card.height * rem;
    const gap = gapRem * rem;

    const chromeRem = rem * interfaceScale;
    const freeWidth = width - budget.chrome.width * chromeRem;
    const stripPileFit =
        budget.stripUnits > 0
            ? (freeWidth - (budget.stripUnits + stripExtra) * gap) /
              ((budget.stripUnits + stripExtra) * cardWidth)
            : Infinity;

    let ownPile = null;
    const pileLines = budget.rows.pile;
    if (!budget.pilesAtCardSize && budget.pileMin) {
        const units = budget.stripUnits + stripExtra;
        const fitFor = (stripUnits) => (freeWidth - stripUnits * gap) / (stripUnits * cardWidth);
        ownPile = clamp(
            fitFor(units - (watching?.ourStripLess ?? budget.ourStripLess)),
            watching?.pileMin ?? budget.pileMin,
            pileCap ?? budget.pileCap
        );
    }
    const stackUnits =
        budget.contentRows && rowsExtra !== undefined
            ? clamp(rowsExtra, minRowsExtra, maxRowsExtra)
            : budget.rows.play * attachmentAllowance;
    const cardUnits =
        budget.rows.play + stackUnits + (watching?.hand ?? budget.rows.hand) * budget.handRatio;
    const freeHeight =
        height -
        (watching?.chromeHeight ?? budget.chrome.height) * chromeRem -
        (tight ? budget.tightFixedHeight : budget.fixedHeight) * rem -
        safeArea * (budget.zoomsSafeArea === false ? 1 : interfaceScale);
    const fitWith = (pileUnits, pileHeight = 0) =>
        (freeHeight - pileHeight) / ((cardUnits + pileUnits) * cardHeight);
    let heightFit;
    if (ownPile === null) {
        heightFit = fitWith(
            pileLines * budget.pileRatio * (1 + (budget.stripLift ?? 0) / card.height)
        );
    } else {
        heightFit = fitWith(0, pileLines * ownPile * cardHeight);
        if (heightFit * budget.pileOfCard < ownPile) {
            heightFit = fitWith(pileLines * budget.pileOfCard);
            ownPile = Math.min(ownPile, heightFit * budget.pileOfCard);
        }
    }
    const rowFit =
        widestRow > 0 ? (freeWidth - widestRow * gap) / (widestRow * cardWidth) : Infinity;

    const stripLimit = budget.pilesAtCardSize ? stripPileFit : Infinity;
    const fitted =
        Math.min(
            tight ? budget.min : budget.max,
            heightFit * (budget.fill ?? 1),
            stripLimit,
            Math.max(rowFit, budget.min)
        ) * cardsSize;
    const scale = toStep(clamp(fitted, absoluteMin, budget.max * Math.max(1, cardsSize)));
    const pile =
        (ownPile !== null ? Math.min(ownPile * Math.max(1, cardsSize), scale) : null) ??
        (budget.pilesAtCardSize ? scale : Math.min(scale * budget.pileRatio, stripPileFit));

    return {
        card: scale,
        pile: toStep(Math.max(pile, absoluteMin)),
        hand: toStep(Math.max(scale * budget.handRatio, absoluteMin)),
        room: heightFit
    };
};

const interfaceReferences = {
    narrow: { width: 390, height: 844 },
    short: { width: 844, height: 390 },
    wide: { width: 1600, height: 950 }
};
const interfaceRanges = { phone: { min: 0.85, max: 1.4 }, wide: { min: 0.8, max: 1.15 } };

export const adaptiveInterfaceScale = (mode, { width, height } = {}) => {
    const wide = !interfaceReferences[mode] || mode === 'wide';
    const reference = wide ? interfaceReferences.wide : interfaceReferences[mode];
    if (!width || !height) {
        return 1;
    }
    const fit = Math.min(width / reference.width, height / reference.height);
    const range = wide ? interfaceRanges.wide : interfaceRanges.phone;
    return clamp(toStep(wide ? desktopInterfaceFit(fit) : fit), range.min, range.max);
};

const growthSides = { phone: 400, desktop: 950 };
const phoneGrowth = 0.25;

export const effectiveCardsSize = (cardsSize = 1, { width, height } = {}) => {
    if (cardsSize <= 1 || !width || !height) {
        return cardsSize;
    }
    const along = clamp(
        (Math.min(width, height) - growthSides.phone) / (growthSides.desktop - growthSides.phone),
        0,
        1
    );
    const growth = phoneGrowth + (1 - phoneGrowth) * along;
    return 1 + (cardsSize - 1) * growth;
};

export const cardRoom = (options) => fitScales({ ...options, cardsSize: 1 }).room;

const fitWithPiles = (options) => {
    const budget = layoutBudgets[options.mode] || layoutBudgets.wide;
    const first = fitScales(options);
    if (!budget.pileMin || first.pile < budget.pileCap) {
        return first;
    }
    const grown = fitScales(options, Math.max(budget.pileCap, first.card * budget.pileRatio));
    return grown.card >= first.card * 0.9 ? grown : first;
};

export const computeAdaptiveScales = (options) => {
    const budget = layoutBudgets[options.mode] || layoutBudgets.wide;
    if (options.auto === false) {
        const size = options.cardsSize ?? 1;
        const at = (ratio) => toStep(Math.max(size * ratio, absoluteMin));
        return {
            card: at(1),
            pile: at(budget.pilesAtCardSize ? 1 : budget.pileRatio),
            hand: at(budget.handRatio),
            tight: false
        };
    }
    options = { ...options, cardsSize: effectiveCardsSize(options.cardsSize, options) };
    const roomy = fitWithPiles(options);
    // Without regard to the cards in play, so the spacing does not change as they come and go
    const tight =
        budget.tightFixedHeight !== undefined &&
        cardRoom({ ...options, rowsExtra: undefined }) < budget.min;
    const packed = tight ? fitWithPiles({ ...options, tight }) : roomy;
    return { ...(packed.card > roomy.card ? packed : roomy), tight };
};
