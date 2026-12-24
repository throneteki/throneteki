import { cardImageSrc } from './cardImageSrc';
import { cardScaleOf } from './cardScale';
import { liftFrames, slapConfig, slapFrames, slapsInto } from './tableFeel';

export const flipConfig = {
    duration: 380,
    exitDuration: 200,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    shuffleGap: 600,
    sequenceDuration: 320,
    turnDuration: 440,
    sequenceStep: 380,
    maxSequence: 2000,
    maxAnimated: 30,
    minDistance: 1
};

const plotDeckPrefix = 'plots:';

let originNow = null;
const boardOrigin = () => {
    if (!originNow) {
        const layer = document.querySelector('[data-flight-layer]');
        const rect = layer?.getBoundingClientRect();
        originNow = rect ? { left: rect.left, top: rect.top } : { left: 0, top: 0 };
        queueMicrotask(() => {
            originNow = null;
        });
    }
    return originNow;
};

const fromScreen = (rect) => {
    const origin = boardOrigin();
    return { ...rect, left: rect.left - origin.left, top: rect.top - origin.top };
};

const rectOf = (el) => {
    const rect = el.getBoundingClientRect();
    return fromScreen({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
};

const topOfPile = (el) => {
    const rect = rectOf(el);
    const stack = el.querySelector('[data-pile-stack]');
    if (stack?.parentElement) {
        rect.top +=
            stack.getBoundingClientRect().top - stack.parentElement.getBoundingClientRect().top;
    }
    return rect;
};

const surfaceOf = (el) =>
    el.querySelector('[data-flip-slot] > [data-card-surface]') ||
    el.querySelector(':scope > [data-card-surface]');
const slotOf = (el) => el.querySelector('[data-flip-slot]') || (surfaceOf(el) && el);
const overlaysOf = (el) => [
    ...(slotOf(el)?.querySelectorAll(':scope > [data-card-overlay]') ?? [])
];
const bodyOf = (el) => surfaceOf(el)?.querySelector(':scope > [data-card-body]');
const imageOf = (body) => body?.querySelector(':scope > [data-card-face] > img');

let landInPopup = null;

export const setLandInPopup = (uuid) => {
    landInPopup = uuid;
};

const leaving = (el) => !!el.closest?.('[data-leaving]');

const ownerOf = (key) => key?.replace(plotDeckPrefix, '');
const ownerAt = (el) =>
    ownerOf(el?.dataset?.flipFrom) ?? el?.closest?.('[data-player]')?.dataset.player;

const measureCards = (root = document, clone = true) => {
    const cards = new Map();
    root.querySelectorAll('[data-flip]').forEach((el) => {
        if (leaving(el)) {
            return;
        }
        const inPopup = !!el.closest('[data-popup]');
        const landsHere = landInPopup === el.dataset.flip;
        if (inPopup ? !landsHere : landsHere && cards.get(el.dataset.flip)?.inPopup) {
            return;
        }
        const rect = rectOf(el);
        const slotEl = el.querySelector('[data-flip-slot]') || el;
        const slot = rectOf(slotEl);
        cards.set(el.dataset.flip, {
            el,
            inPopup,
            ...rect,
            slot,
            slotEl,
            holdsCards: el.querySelector('[data-flip]') !== null,
            from: el.dataset.flipFrom,
            owner: ownerAt(el),
            parent: el.parentElement?.closest('[data-flip]')?.dataset.flip,
            source: el.dataset.flipSource,
            face: imageOf(bodyOf(el))?.getAttribute('src'),
            faceNode: clone ? bodyOf(el)?.cloneNode(true) : undefined,
            under: el.dataset.flipUnder !== undefined,
            underOf: el.dataset.flipUnder || undefined,
            rot: Number(el.dataset.flipRot) || 0,
            scale: cardScaleOf(el),
            z: el.dataset.flipZ === undefined ? undefined : Number(el.dataset.flipZ)
        });
    });
    return cards;
};

const measureDecks = (root = document) => {
    const decks = new Map();
    root.querySelectorAll('[data-flip-deck]').forEach((el) => {
        decks.set(el.dataset.flipDeck, {
            ...topOfPile(el),
            scale: cardScaleOf(el),
            el,
            shell: deckShells.get(el.dataset.flipDeck)
        });
    });
    return decks;
};

const sizeBetween = (from, to) => {
    const ratio = from?.scale && to?.scale ? from.scale / to.scale : 1;
    return Math.abs(ratio - 1) < 0.01 ? undefined : ratio;
};

const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

export const changeBetween = (from, to, back = cardImageSrc('cardback')) => {
    const turnsOver = !!from.face && !!to.face && from.face !== to.face;
    // A facedown plot is an upright back laid sideways, so a plot turning facedown does not rotate
    const bothSideways = isWide(from.slot) && isWide(to.slot);
    return {
        travel: from.source !== to.source,
        rotate: bothSideways ? 0 : (from.rot || 0) - (to.rot || 0),
        ...(turnsOver && {
            turnFrom: from.face,
            turnNode: from.faceNode,
            turnTo: to.face,
            reveal: to.face !== back
        })
    };
};

const isWide = (rect) => !!rect && rect.width > rect.height;

const turnOf = ({ turnFrom, turnNode, turnTo, reveal }) =>
    turnFrom ? { turnFrom, turnNode, turnTo, reveal } : {};

const aboutCentre = (fromSlot, to) => {
    const from = centre(fromSlot);
    const middle = centre(to.slot);
    return {
        dx: from.x - middle.x,
        dy: from.y - middle.y,
        origin: { x: middle.x - to.left, y: middle.y - to.top }
    };
};

const alone = (was, now) =>
    was.solo && now.holdsCards
        ? { ...now, el: now.slotEl, left: now.slot.left, top: now.slot.top }
        : now;

const planMove = (uuid, was, arrived, change, config) => {
    const now = alone(was, arrived);
    const turned = was.el !== now.el && change.rotate !== 0;
    const places = {
        old: { left: was.left, top: was.top },
        now: { left: now.left, top: now.top },
        fromSource: was.source,
        fromOwner: was.owner,
        liftedFrom: was.source,
        toSource: now.source,
        toOwner: now.owner,
        nested: now.source === 'attached',
        z: now.z,
        size: sizeBetween(was, now)
    };
    if (turned) {
        return {
            type: 'move',
            uuid,
            el: now.el,
            ...aboutCentre(was.slot, now),
            rotate: change.rotate,
            travel: change.travel,
            ...places
        };
    }

    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (Math.abs(dx) < config.minDistance && Math.abs(dy) < config.minDistance) {
        return slotShift(uuid, was, now, config);
    }

    return { type: 'move', uuid, el: now.el, dx, dy, rotate: 0, travel: change.travel, ...places };
};

const slotShift = (uuid, was, now, config) => {
    if (!was.slot || !now.slot || now.slotEl === now.el) {
        return null;
    }
    const dx = was.slot.left - now.slot.left;
    const dy = was.slot.top - now.slot.top;
    if (Math.abs(dx) < config.minDistance && Math.abs(dy) < config.minDistance) {
        return null;
    }
    return {
        type: 'move',
        uuid,
        el: now.slotEl,
        dx,
        dy,
        rotate: 0,
        travel: false,
        slotOnly: true,
        old: { left: was.slot.left, top: was.slot.top },
        now: { left: now.slot.left, top: now.slot.top },
        toSource: now.source,
        toOwner: now.owner
    };
};

// A hand card that has vanished most likely went back to its owner's draw deck
const returnedToDeck = (was, decks) => {
    const deck = was.source === 'hand' && was.from && decks.get(was.from);
    return deck ? { ...deck, source: 'draw deck', owner: ownerOf(was.from) } : null;
};

const liesSideways = (rect, rot) => {
    const upright = ((rot || 0) / 90) % 2 === 0;
    return upright ? rect.width > rect.height : rect.height > rect.width;
};

const restingIn = (pile, was, back) => {
    const hidden = pile.hidden ?? pile.source === 'draw deck';
    const knowsAngle = pile.sideways !== undefined && pile.width !== undefined && !!was.slot;
    return {
        source: pile.source,
        rot: knowsAngle
            ? pile.sideways === liesSideways(was.slot, was.rot)
                ? 0
                : 90
            : was.rot || 0,
        face: hidden ? back : (pile.face ?? was.face)
    };
};

const inPile = (pile, source) =>
    pile && pile.source === source ? { pileEl: pile.pileEl, depth: pile.depth } : {};

const lyingIn = (deck, now, back) => ({
    source: null,
    rot: deck.width === undefined ? now.rot || 0 : 0,
    face: back
});

export const planFlip = ({
    before,
    after,
    decks = new Map(),
    findPile = () => null,
    deckLeft = new Map(),
    config = flipConfig
}) => {
    if (!before || before.size === 0) {
        return [];
    }

    const back = cardImageSrc('cardback');
    const plan = [];
    for (const [uuid, now] of after) {
        const was = before.get(uuid);
        if (was) {
            const change = changeBetween(was, now, back);
            const move = planMove(uuid, was, now, change, config);
            const under =
                (!!now.underOf && before.get(now.underOf)?.source === now.source) ||
                (now.source === 'underneath' && !now.inPopup);
            if (move) {
                plan.push({
                    ...move,
                    ...turnOf(change),
                    ...(under && { under }),
                    ...(move.travel && inPile(findPile(uuid), now.source))
                });
            } else if (change.turnFrom && now.el) {
                plan.push({ type: 'turn', uuid, el: now.el, ...turnOf(change) });
            }
            continue;
        }

        const from = now.from || deckLeft.get(uuid);
        const origin = from && decks.get(from);
        // A card newly shown under a pile's top card came from the deck only if the top card did; otherwise the
        // top card leaving uncovered it
        const uncovered = now.under && (!now.underOf || before.has(now.underOf));
        if ((!origin && (now.under || findPile(uuid))) || (origin && uncovered)) {
            continue;
        }
        if (!origin) {
            plan.push({
                type: 'fade',
                uuid,
                el: now.el,
                travel: true,
                now: { left: now.left, top: now.top },
                toSource: now.source
            });
            continue;
        }

        const change = changeBetween(lyingIn(origin, now, back), now, back);
        plan.push({
            type: 'move',
            uuid,
            el: now.el,
            dx: origin.left - now.left,
            dy: origin.top - now.top,
            ...(change.rotate !== 0 && aboutCentre(origin, now)),
            rotate: change.rotate,
            travel: change.travel,
            sequential: !from.startsWith(plotDeckPrefix),
            fromSource: from.startsWith(plotDeckPrefix) ? 'plot deck' : 'draw deck',
            fromOwner: ownerOf(from),
            size: sizeBetween(origin, now),
            ...turnOf(change),
            old: { left: origin.left, top: origin.top },
            now: { left: now.left, top: now.top },
            toSource: now.source,
            toOwner: now.owner,
            ...inPile(findPile(uuid), now.source)
        });
    }

    for (let [uuid, was] of before) {
        const left = !!was.el && was.el.isConnected && leaving(was.el);
        const gone = was.el ? !was.el.isConnected || left : !!was.faceNode;
        if (after.has(uuid) || !gone) {
            continue;
        }
        // A card still in a leaving part stays there as it goes, so a copy of it makes the journey
        if (left) {
            was = { ...was, el: null };
        }

        const found = findPile(uuid);
        if (found && found.source === was.source) {
            if (!was.under && !was.inPopup && found.pileEl) {
                plan.push({
                    type: 'stay',
                    el: was.el,
                    ...(!was.el && { built: { uuid, faceNode: was.faceNode, rot: was.rot || 0 } }),
                    rect: was,
                    area: found.area,
                    pileEl: found.pileEl,
                    now: {
                        left: found.left,
                        top: found.top,
                        width: found.width,
                        height: found.height
                    }
                });
            }
            continue;
        }
        const pile = found || returnedToDeck(was, decks);
        if (!pile) {
            if (was.el) {
                plan.push({
                    type: 'exit',
                    el: was.el,
                    rect: was,
                    fromSource: was.source,
                    fromOwner: was.owner
                });
            }
            continue;
        }

        const change = changeBetween(was, restingIn(pile, was, back), back);
        const turned = change.rotate !== 0;
        const middle = turned && centre(was.slot);
        const target = turned && centre(pile);
        plan.push({
            type: 'ghost',
            el: was.el,
            ...(!was.el && { built: { uuid, faceNode: was.faceNode, rot: was.rot || 0 } }),
            rect: was,
            dx: turned ? target.x - middle.x : pile.left - was.left,
            dy: turned ? target.y - middle.y : pile.top - was.top,
            ...(turned && {
                rotate: change.rotate,
                origin: { x: middle.x - was.left, y: middle.y - was.top }
            }),
            ...(change.turnTo && { turnTo: change.turnTo }),
            size: sizeBetween(pile, was),
            travel: true,
            behind: !!was.under || !!pile.covered || isCovered(was.source),
            area: pile.area,
            pileEl: pile.pileEl,
            old: { left: was.left, top: was.top },
            now: { left: pile.left, top: pile.top, width: pile.width, height: pile.height },
            fromSource: was.source,
            fromOwner: was.owner,
            liftedFrom: was.el ? was.source : 'carried',
            toSource: pile.source,
            toOwner: pile.owner ?? ownerAt(pile.pileEl ?? pile.el),
            depth: pile.depth,
            returning: pile.source === 'draw deck'
        });
    }

    for (const [uuid, deckKey] of deckLeft) {
        const origin = decks.get(deckKey);
        const pile = !before.has(uuid) && !after.has(uuid) && findPile(uuid);
        const faceNode = origin?.shell && cardBackLike(origin.shell);
        if (!pile || pile.source === 'draw deck' || !faceNode) {
            continue;
        }
        const was = { ...origin, slot: origin, rot: 0, source: 'draw deck', face: back };
        const change = changeBetween(was, restingIn(pile, was, back), back);
        const turned = change.rotate !== 0;
        const middle = turned && centre(origin);
        const target = turned && centre(pile);
        plan.push({
            type: 'ghost',
            el: null,
            built: { uuid, faceNode, rot: 0 },
            rect: {
                left: origin.left,
                top: origin.top,
                width: origin.width,
                height: origin.height
            },
            dx: turned ? target.x - middle.x : pile.left - origin.left,
            dy: turned ? target.y - middle.y : pile.top - origin.top,
            ...(turned && {
                rotate: change.rotate,
                origin: { x: middle.x - origin.left, y: middle.y - origin.top }
            }),
            ...(change.turnTo && { turnTo: change.turnTo, reveal: true }),
            size: sizeBetween(pile, origin),
            travel: true,
            behind: !!pile.covered,
            area: pile.area,
            pileEl: pile.pileEl,
            old: { left: origin.left, top: origin.top },
            now: { left: pile.left, top: pile.top, width: pile.width, height: pile.height },
            fromSource: 'draw deck',
            fromOwner: ownerOf(deckKey),
            liftedFrom: 'carried',
            toSource: pile.source,
            toOwner: ownerAt(pile.pileEl),
            depth: pile.depth
        });
    }

    return relativeToParents(plan, after, config);
};

const relativeToParents = (plan, after, config) => {
    const leads = new Map(plan.filter((item) => item.uuid).map((item) => [item.uuid, item]));
    return plan.filter((item) => {
        const lead = leads.get(item.uuid && after.get(item.uuid)?.parent);
        if (!lead || lead.slotOnly) {
            return true;
        }
        if (item.type !== 'move' || lead.type !== 'move' || lead.rotate || lead.size) {
            return false;
        }

        item.dx -= lead.dx;
        item.dy -= lead.dy;
        return Math.abs(item.dx) >= config.minDistance || Math.abs(item.dy) >= config.minDistance;
    });
};

export const sequenceStep = (count, config = flipConfig) =>
    count > 1
        ? Math.min(config.sequenceStep, (config.maxSequence - config.duration) / (count - 1))
        : 0;

export const sequenceDelays = (count, config = flipConfig) => {
    const step = sequenceStep(count, config);
    return Array.from({ length: count }, (_, index) => index * step);
};

const sameRow = 20;
const byOldPlace = (a, b) => {
    if (!a.old || !b.old) {
        return 0;
    }

    const rows = a.old.top - b.old.top;
    return Math.abs(rows) > sameRow ? rows : a.old.left - b.old.left;
};

const pileOf = (item) => item.pileEl ?? item.toSource;

const stackTopLast = (items) => {
    const piles = new Set(items.map(pileOf).filter(Boolean));
    for (const pile of piles) {
        const places = items.flatMap((item, index) => (pileOf(item) === pile ? [index] : []));
        const ordered = places
            .map((index) => items[index])
            .sort((a, b) => {
                if (a.depth !== undefined && b.depth !== undefined) {
                    return b.depth - a.depth;
                }
                if ((a.type === 'ghost') !== (b.type === 'ghost')) {
                    return a.type === 'ghost' ? -1 : 1;
                }
                return (b.depth ?? 0) - (a.depth ?? 0);
            });
        places.forEach((index, position) => {
            items[index] = ordered[position];
        });
    }
};

export const holdAfterReturns = (plan, config = flipConfig) =>
    plan.filter((item) => item.returning).length > 1 ? config.duration + config.shuffleGap : 0;

const landsAt = (item) =>
    item.delay +
    (!item.returning && !item.nested && slapsInto(item.toSource) ? slapConfig.move : item.duration);

// A pile shows what was on it until the first card lands, and each card that lands until the next one covers it
const holdPiles = (items) => {
    const landings = new Map();
    for (const item of items) {
        if (item.pileEl && item.travel && ['move', 'ghost'].includes(item.type)) {
            landings.set(item.pileEl, [...(landings.get(item.pileEl) ?? []), landsAt(item)]);
        }
    }
    return items.flatMap((item) => {
        const times = landings.get(item.pileEl) ?? [];
        if (item.type === 'stay') {
            return times.length ? [{ ...item, keep: Math.min(...times) }] : [];
        }
        if (item.type === 'ghost' && item.pileEl) {
            const later = times.filter((time) => time > landsAt(item));
            return [later.length ? { ...item, keep: Math.min(...later) } : item];
        }
        return [item];
    });
};

const changesZone = (item) => item.fromSource != null && item.fromSource !== item.toSource;
const leavesZone = (item) => (item.type === 'exit' || item.travel) && changesZone(item);
const arrivesIn = (item) => item.type === 'move' && item.travel && changesZone(item);
const fromZone = (item) => `${item.fromOwner ?? ''}|${item.fromSource}`;
const toZone = (item) => `${item.toOwner ?? ''}|${item.toSource}`;

// Groups zones that wait on each other, directly or through others (Tarjan's strongly connected components)
const cyclesIn = (zones) => {
    const next = (key) => {
        const { into, out } = zones.get(key);
        return into.length ? out.filter(arrivesIn).map(toZone) : [];
    };
    const index = new Map();
    const low = new Map();
    const cycleOf = new Map();
    const stack = [];
    let count = 0;
    const visit = (key) => {
        index.set(key, count);
        low.set(key, count);
        count++;
        stack.push(key);
        for (const to of next(key)) {
            if (!index.has(to)) {
                visit(to);
                low.set(key, Math.min(low.get(key), low.get(to)));
            } else if (!cycleOf.has(to)) {
                low.set(key, Math.min(low.get(key), index.get(to)));
            }
        }
        if (low.get(key) === index.get(key)) {
            let member;
            do {
                member = stack.pop();
                cycleOf.set(member, key);
            } while (member !== key);
        }
    };
    [...zones.keys()].forEach((key) => index.has(key) || visit(key));
    return cycleOf;
};
const doneAt = (item) => (item.type === 'exit' ? item.delay + item.duration : landsAt(item));
const travelOf = (item) => doneAt(item) - item.delay;
const slaps = (item) =>
    ['move', 'ghost'].includes(item.type) &&
    !item.returning &&
    !item.nested &&
    slapsInto(item.toSource);
const paceOf = (item) => ({
    duration: travelOf(item),
    easing: slaps(item) ? slapConfig.easing : flipConfig.easing
});
const latest = (items) => items.reduce((last, item) => (doneAt(item) > doneAt(last) ? item : last));
const earliest = (items) =>
    items.reduce((first, item) => (item.delay < first.delay ? item : first));

export const scheduleFlip = (plan, config = flipConfig) => {
    const hold = holdAfterReturns(plan, config);
    const travellers = plan
        .filter((item) => item.type !== 'exit' && item.travel && !item.returning)
        .sort(byOldPlace);
    stackTopLast(travellers);
    const delays = sequenceDelays(travellers.length, config);
    const duration = travellers.length > 1 ? config.sequenceDuration : config.duration;

    const scheduled = plan.map((item) => {
        if (item.type === 'exit') {
            return { ...item, delay: 0, duration: config.exitDuration };
        }
        if (item.returning) {
            return { ...item, delay: 0, duration: config.duration };
        }
        if (item.travel) {
            const wait = item.sequential ? hold : 0;
            return { ...item, delay: delays[travellers.indexOf(item)] + wait, duration };
        }
        return { ...item, delay: 0, duration: config.duration };
    });

    const leavers = scheduled.filter(leavesZone);
    const arrivals = scheduled.filter(arrivesIn);
    const zones = new Map();
    const zone = (key) => zones.get(key) ?? zones.set(key, { into: [], out: [] }).get(key);
    arrivals.forEach((item) => zone(toZone(item)).into.push(item));
    leavers.forEach((item) => zone(fromZone(item)).out.push(item));
    const cycleOf = cyclesIn(zones);
    // A card held in one zone can be the last to leave another, so waits pass along a chain. Zones that wait on
    // each other (a swap) do not hold each other back, or each wait would push back the other.
    const shifts = new Map();
    const shiftOf = (key) => {
        if (!shifts.has(key)) {
            const { into, out } = zones.get(key);
            const inCycle = (item) =>
                arrivesIn(item) && cycleOf.get(toZone(item)) === cycleOf.get(key);
            const left = out
                .filter((item) => !inCycle(item))
                .map((item) => doneAt(item) + (arrivesIn(item) ? shiftOf(toZone(item)) : 0));
            const first = Math.min(...into.map((item) => item.delay));
            shifts.set(
                key,
                into.length && left.length ? Math.max(0, Math.max(...left) - first) : 0
            );
        }
        return shifts.get(key);
    };
    [...zones.keys()].forEach(shiftOf);
    for (const [key, { into }] of zones) {
        into.forEach((item) => (item.delay += shifts.get(key)));
    }
    const lastOut = new Map();
    for (const item of leavers) {
        const key = fromZone(item);
        lastOut.set(key, latest([item, lastOut.get(key) ?? item]));
    }

    return holdPiles(scheduled).map((item) => {
        if (item.type !== 'move' || item.travel) {
            return item;
        }
        const left = lastOut.get(toZone(item));
        if (left) {
            return { ...item, delay: doneAt(left), ...paceOf(left) };
        }
        const into = zones.get(toZone(item))?.into ?? [];
        if (into.length > 0) {
            const first = earliest(into);
            return { ...item, delay: first.delay, ...paceOf(first) };
        }
        return { ...item, delay: 0, duration: config.duration };
    });
};

let pending = null;
let ignored = null;
let dropOrigin = null;
const piles = new Map();

const claimed = new Set();
export const claimFlights = (uuids) => {
    uuids.forEach((uuid) => claimed.add(uuid));
};

export const setFlipIgnored = (uuid) => {
    ignored = uuid;
};

export const setDropOrigin = (origin) => {
    dropOrigin = origin?.rect ? { ...origin, rect: fromScreen(origin.rect) } : origin;
};

export const registerPile = (id, entry) => {
    piles.set(id, entry);
    return () => piles.delete(id);
};

const isCovered = (source) =>
    [...piles.values()].some(
        (entry) =>
            entry.source === source && entry.covered && entry.el.isConnected && !leaving(entry.el)
    );

const findPile = (uuid) => {
    for (const entry of piles.values()) {
        if (entry.uuids.has(uuid) && entry.el.isConnected && !leaving(entry.el)) {
            const code = entry.codes?.get(uuid);
            return {
                ...topOfPile(entry.el),
                pileEl: entry.el,
                source: entry.source,
                depth: entry.uuids.get(uuid),
                covered: !!entry.covered,
                area: entry.el.closest('[data-flip-layers]'),
                hidden: !!entry.hidden || !code,
                scale: cardScaleOf(entry.el),
                sideways: entry.sideways,
                face: code ? cardImageSrc(code) : undefined
            };
        }
    }
    return null;
};

let holdUntil = 0;

export const holdFlip = (milliseconds) => {
    holdUntil = Math.max(holdUntil, performance.now() + milliseconds);
};

let settleUntil = 0;

export const holdUntilSettled = (longest) => {
    settleUntil = performance.now() + longest;
};

export const boardSettled = () => {
    settleUntil = 0;
};

const heldUntil = () => Math.max(holdUntil, settleUntil);

let paused = false;
export const setFlipPaused = (value) => {
    paused = value;
};

export const motionSettingOff = () => document.documentElement.dataset.motion === 'off';

export const motionOff = () =>
    document.hidden || paused || performance.now() < heldUntil() || motionSettingOff();

let drawHoldUntil = 0;

// A pause and the opening settle can end early, so a wait for either is checked again rather than waited out
const holdRecheck = 100;

export const drawHoldRemaining = () => {
    const now = performance.now();
    const remaining = Math.max(0, Math.max(drawHoldUntil, heldUntil()) - now);
    return paused ? holdRecheck : settleUntil > now ? Math.min(remaining, holdRecheck) : remaining;
};

export const wasOnBoard = (uuid) => !!pending && pending.has(uuid);

let deckLeft = new Map();
let deckShells = new Map();

const deckCards = (game) =>
    new Map(
        Object.values(game?.players ?? {}).flatMap((player) =>
            (player.cardPiles?.drawDeck ?? []).map((card) => [card.uuid, player.user?.username])
        )
    );

// The cards that have left a draw deck, by the deck they left: a card can come from a deck to anywhere
const leftDecks = (previous, next) => {
    const now = deckCards(next);
    return new Map([...deckCards(previous)].filter(([uuid, owner]) => owner && !now.has(uuid)));
};

export const captureCards = (previous, next) => {
    const cards = motionOff() ? null : measureCards();
    deckLeft = previous && next ? leftDecks(previous, next) : new Map();
    deckShells = new Map(
        deckLeft.size === 0
            ? []
            : [...document.querySelectorAll('[data-flip-deck]')].map((el) => [
                  el.dataset.flipDeck,
                  el.querySelector('[data-card-body]')?.cloneNode(false)
              ])
    );
    if (dropOrigin) {
        if (cards) {
            const { uuid, rect, source, rot, faceNode, under } = dropOrigin;
            const body = faceNode && bodyAround(faceNode);
            cards.set(uuid, {
                el: null,
                ...rect,
                slot: rect,
                source,
                rot,
                solo: true,
                under,
                faceNode: body,
                face: imageOf(body)?.getAttribute('src')
            });
        }
        dropOrigin = null;
        ignored = null;
    }
    pending = cards;
};

const bodyAround = (face) => {
    const body = document.createElement('div');
    body.dataset.cardBody = '';
    body.className = 'card-body';
    body.append(face);
    return body;
};

// Two flight layers: above the board, or under piles' top cards (inside data-flip-layers). The adaptive board's
// scrolling content has its own upper layer (data-flight-layer), so flights scroll with it.
const hosts = {};
const areaHosts = new WeakMap();
const getHost = (behind, area) => {
    if (behind && area?.isConnected) {
        let inner = areaHosts.get(area);
        if (!inner?.isConnected) {
            inner = document.createElement('div');
            inner.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:199';
            area.appendChild(inner);
            areaHosts.set(area, inner);
        }
        return inner;
    }
    const board = !behind && document.querySelector('[data-flight-layer]');
    if (board) {
        return board;
    }

    const name = behind ? 'behind' : 'above';
    if (!hosts[name]?.isConnected) {
        hosts[name] = document.createElement('div');
        hosts[name].style.cssText =
            `position:fixed;inset:0;pointer-events:none;z-index:${behind ? 199 : 205}`;
        document.body.appendChild(hosts[name]);
    }
    return hosts[name];
};

const detach = (el, rect, behind = false, area = null) => {
    const host = getHost(behind, area);
    const origin = host.getBoundingClientRect();
    const board = boardOrigin();
    el.style.cssText += `;position:absolute;left:${rect.left + board.left - origin.left}px;top:${rect.top + board.top - origin.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;transform:none`;
    if (rect.scale) {
        el.style.setProperty('--card-scale', String(rect.scale));
    }
    host.appendChild(el);
};

const whenOver = (animation, done) => animation.finished.then(done, done);

// Only animations that end: a card also runs its own endless ones (a loading spinner, a pulsing ring)
const endingAnimations = (el) =>
    el
        .getAnimations({ subtree: true })
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime));

const originOf = (slot, part) =>
    `${slot.clientWidth / 2 - part.offsetLeft}px ${slot.clientHeight / 2 - part.offsetTop}px`;

const animateCard = (el, frames, options) => {
    const surface = surfaceOf(el);
    if (!surface) {
        return;
    }

    surface.animate(frames.card, options);

    const slot = slotOf(el);
    for (const part of overlaysOf(el)) {
        const transformOrigin = originOf(slot, part);
        part.animate(
            frames.card.map((frame) => ({
                ...frame,
                ...(frames.rest !== undefined &&
                    frame.rotate === frames.rest && { rotate: '0deg' }),
                transformOrigin
            })),
            options
        );
    }

    if (frames.lift) {
        bodyOf(el)?.animate(frames.lift, { ...options, pseudoElement: '::after' });
    }
};

export const turnAxis = ({ width, height }) => (width > height ? 'X' : 'Y');

const spin = (outgoing, incoming, { delay, duration }) => {
    const shape = incoming.clientWidth ? incoming : outgoing;
    const axis = turnAxis({ width: shape.clientWidth, height: shape.clientHeight });
    const turned = (angle) => `perspective(700px) rotate${axis}(${angle}deg)`;
    const card = outgoing.parentElement;
    card?.animate(
        [
            { transform: turned(0), offset: 0, easing: 'ease-in' },
            { transform: turned(90), offset: 0.5 },
            { transform: turned(-90), offset: 0.5, easing: 'ease-out' },
            { transform: turned(0), offset: 1 }
        ],
        // Not a 'flip' animation: the next update cancels those, leaving the faces to swap without turning
        { duration, delay }
    );
    const shown = (from, to) => [
        { opacity: from, offset: 0 },
        { opacity: from, offset: 0.5 },
        { opacity: to, offset: 0.5 },
        { opacity: to, offset: 1 }
    ];
    incoming.animate(shown(0, 1), { duration, delay, fill: 'backwards' });
    return outgoing.animate(shown(1, 0), { duration, delay, fill: 'both' });
};

const fadeOverlays = (el, { delay, duration }) =>
    overlaysOf(el).forEach((part) =>
        part.animate(
            [
                { opacity: 1 },
                { opacity: 0, offset: 0.4 },
                { opacity: 0, offset: 0.6 },
                { opacity: 1 }
            ],
            { id: 'flip', duration, delay, easing: 'linear' }
        )
    );

const shownBody = (src) =>
    [...document.querySelectorAll('[data-card-body]')]
        .find((body) => imageOf(body)?.getAttribute('src') === src)
        ?.cloneNode(true);

const builtBody = (src, like) => {
    const body = like.cloneNode(false);
    const face = document.createElement('div');
    face.dataset.cardFace = '';
    face.className = 'absolute inset-0 overflow-hidden rounded-[inherit]';
    const image = document.createElement('img');
    image.setAttribute('src', src);
    image.alt = '';
    image.draggable = false;
    image.className = 'absolute left-0 top-0 h-full w-full pointer-events-none select-none';
    const loading = document.createElement('div');
    loading.dataset.cardSkeleton = '';
    loading.className =
        'absolute inset-0 animate-pulse rounded-[inherit] border border-zinc-700 bg-zinc-900';
    face.append(loading, image);
    body.append(face);
    return body;
};

const isPortrait = (src) => {
    if (src === cardImageSrc('cardback')) {
        return true;
    }

    const probe = new Image();
    probe.src = src;
    return probe.complete && probe.naturalWidth > 0
        ? probe.naturalHeight > probe.naturalWidth
        : undefined;
};

const bodyFor = (src, like) => {
    const body = shownBody(src) || builtBody(src, like);
    const width = like.clientWidth;
    const height = like.clientHeight;
    const portrait = isPortrait(src);
    if (!body || !width || !height || portrait === undefined || portrait === height > width) {
        return body;
    }

    const turned = document.createElement('div');
    turned.style.cssText = `position:absolute;border-radius:inherit;width:${height}px;height:${width}px;left:${(width - height) / 2}px;top:${(height - width) / 2}px;transform:rotate(90deg)`;
    turned.append(...body.children);
    const holder = like.cloneNode(false);
    holder.append(turned);
    return holder;
};

export const cardBackLike = (like) => bodyFor(cardImageSrc('cardback'), like);

export const flipRemaining = (el) =>
    Math.max(
        0,
        ...el
            .getAnimations({ subtree: true })
            .filter((animation) => animation.id === 'flip')
            .map(
                (animation) =>
                    animation.effect.getComputedTiming().endTime - (animation.currentTime ?? 0)
            )
    );

const turnAway = (el, { to, delay, duration }) => {
    const outgoing = bodyOf(el);
    const incoming = outgoing && bodyFor(to, outgoing);
    if (!incoming) {
        return;
    }

    outgoing.after(incoming);
    spin(outgoing, incoming, { delay, duration });
    fadeOverlays(el, { delay, duration });
};

const turnFace = (el, { from, node, delay, duration }) => {
    const incoming = bodyOf(el);
    if (!incoming) {
        return;
    }

    // A back is always made to fit: the copy from before may be an upright back, which does not fit a plot
    const isBack = from === cardImageSrc('cardback');
    const outgoing = (!isBack && node) || (from && bodyFor(from, incoming)) || node;
    if (!outgoing) {
        return;
    }

    incoming.before(outgoing);
    whenOver(spin(outgoing, incoming, { delay, duration }), () => outgoing.remove());
    fadeOverlays(el, { delay, duration });
};

const revealGlow = [
    { boxShadow: '0 0 0 0 rgba(255, 255, 255, 0)' },
    {
        boxShadow:
            '0 0 calc(16px * var(--card-scale, 1)) calc(5px * var(--card-scale, 1)) rgba(255, 255, 255, 0.75)',
        offset: 0.5
    },
    { boxShadow: '0 0 0 0 rgba(255, 255, 255, 0)' }
];
const rise = [{ scale: 1 }, { scale: 1.08, offset: 0.5 }, { scale: 1 }];
const highlightFade = 220;
const glowLength = 520;

const landHighlight = (el, { delay, duration, reveal = false }) => {
    const surface = surfaceOf(el);
    if (!surface) {
        return;
    }

    const hidden = duration + (reveal ? glowLength : 0);
    const total = hidden + highlightFade;
    surface.animate(
        [
            { boxShadow: 'none', offset: 0 },
            { boxShadow: 'none', offset: hidden / total },
            { offset: 1 }
        ],
        { id: 'flip', duration: total, delay, easing: 'linear', fill: 'backwards' }
    );
    surface.animate([{ '--ring-glow': 'hidden' }, { '--ring-glow': 'hidden' }], {
        id: 'flip',
        duration: total,
        delay,
        fill: 'backwards'
    });
    if (reveal) {
        surface.animate(revealGlow, { id: 'flip', duration: glowLength, delay: delay + duration });
    }
};

const turnHighlight = (el, { delay, duration, reveal = false }) => {
    const surface = surfaceOf(el);
    if (reveal && surface && getComputedStyle(surface).boxShadow === 'none') {
        surface.animate(revealGlow, { id: 'flip', duration: glowLength, delay: delay + duration });
    }
};

const turnInPlace = ({ el, turnFrom, turnNode, delay, reveal }) => {
    const duration = flipConfig.turnDuration;
    turnFace(el, { from: turnFrom, node: turnNode, delay, duration });
    animateCard(el, { card: rise }, { id: 'flip', duration, delay, easing: 'ease-in-out' });
    turnHighlight(el, { delay, duration, reveal });
};

export const pulseCard = (slot) => {
    if (!slot || motionOff()) {
        return;
    }

    animateCard(slot, { card: rise }, { id: 'kneel', duration: 380, easing: 'ease-in-out' });
};

const liftCard = (el, { delay, duration, toSource, liftedFrom }) => {
    const frames = liftFrames({ uuid: el.dataset.flip, toSource, fromSource: liftedFrom });
    animateCard(el, frames, {
        id: 'flip',
        duration,
        delay,
        easing: 'linear',
        fill: 'backwards'
    });
};

const slapTotal = slapConfig.move + slapConfig.settle;
const slapShare = slapConfig.move / slapTotal;

const bounceCard = (el, { delay, toSource, liftedFrom }) => {
    const frames = slapFrames({ uuid: el.dataset.flip, toSource, fromSource: liftedFrom });
    animateCard(el, frames, {
        id: 'flip',
        duration: frames.total,
        delay,
        easing: 'linear',
        fill: 'backwards'
    });
};

const slapKeyframes = (item) => {
    const frames = keyframesFor(item);
    const end = frames[frames.length - 1];
    const lead = frames.slice(0, -1).map((frame) => ({ ...frame }));
    lead[0].offset = 0;
    lead[lead.length - 1].easing = slapConfig.easing;

    return [...lead, { ...end, offset: slapShare }, { ...end, offset: 1 }];
};

// A carried card has no element left, so one is built from its face (a sideways back keeps its face rotated inside,
// so a sideways face can replace it without stretching)
const buildGhost = ({ uuid, faceNode, rot }, rect) => {
    const surface = document.createElement('div');
    surface.dataset.cardSurface = '';
    surface.style.cssText = `position:absolute;left:0;top:0;width:${rect.width}px;height:${rect.height}px;border-radius:calc(var(--card-scale, 1) * 0.25rem)`;
    if ((rot / 90) % 2 !== 0) {
        const turned = document.createElement('div');
        turned.style.cssText = `position:absolute;border-radius:inherit;width:${rect.height}px;height:${rect.width}px;left:${(rect.width - rect.height) / 2}px;top:${(rect.height - rect.width) / 2}px;transform:rotate(${rot}deg)`;
        turned.append(...faceNode.children);
        faceNode.append(turned);
    }
    surface.append(faceNode);

    const el = document.createElement('div');
    el.dataset.flip = uuid;
    el.append(surface);
    return el;
};

const labelFade = 450;
const labelHolds = new WeakMap();
const labelOf = (el) =>
    el?.closest?.('[data-labelled-area]')?.querySelector(':scope > [data-area-label]') ?? null;

const holdLabel = (label) => {
    if (!label) {
        return () => {};
    }
    const holds = (labelHolds.get(label) ?? 0) + 1;
    labelHolds.set(label, holds);
    if (holds === 1) {
        label.getAnimations().forEach((animation) => animation.cancel());
        label.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 60000, fill: 'both' });
    }
    let released = false;
    return () => {
        if (released) {
            return;
        }
        released = true;
        const left = (labelHolds.get(label) ?? 1) - 1;
        labelHolds.set(label, left);
        if (left > 0) {
            return;
        }
        label.getAnimations().forEach((animation) => animation.cancel());
        label.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: labelFade,
            easing: 'ease-out'
        });
    };
};

const animateGhost = (item) => {
    const showLabel = holdLabel(labelOf(item.pileEl));
    const { rect, dx, dy, rotate, origin, turnTo, delay, duration, returning, toSource, size } =
        item;
    const el = item.el ?? buildGhost(item.built, rect);
    detach(el, rect, item.behind, item.area);
    surfaceOf(el)?.style.setProperty('box-shadow', 'none');
    surfaceOf(el)?.style.setProperty('--ring-glow', 'hidden');
    if (origin) {
        el.style.transformOrigin = `${origin.x}px ${origin.y}px`;
    } else if (size) {
        el.style.transformOrigin = '0 0';
    }

    const slap = !returning && slapsInto(toSource);
    if (slap) {
        bounceCard(el, { delay, toSource, liftedFrom: item.liftedFrom });
    } else {
        liftCard(el, { delay, duration, toSource, liftedFrom: item.liftedFrom });
    }
    if (turnTo) {
        turnAway(el, { to: turnTo, delay, duration: slap ? slapConfig.move : duration });
    }

    const turn = (angle) => (rotate ? ` rotate(${angle}deg)` : '');
    const scaled = (scale) => (size ? ` scale(${scale})` : '');
    const start = { transform: `translate(0, 0)${turn(0)}${scaled(1)}` };
    const end = { transform: `translate(${dx}px, ${dy}px)${turn(-rotate)}${scaled(size)}` };
    const animation = slap
        ? el.animate(
              [
                  { ...start, offset: 0, easing: slapConfig.easing },
                  { ...end, offset: slapShare },
                  { ...end, offset: 1 }
              ],
              { duration: slapTotal, delay, easing: 'linear', fill: 'both' }
          )
        : el.animate([start, end], {
              duration,
              delay,
              easing: flipConfig.easing,
              fill: 'both'
          });
    if (item.pileEl) {
        steer({
            el,
            box: rect,
            planned: item.now,
            target: () => (item.pileEl.isConnected ? topOfPile(item.pileEl) : null),
            progress: progressOf(animation, delay, slap ? slapConfig.move : duration)
        });
    }
    const held = item.keep
        ? el.animate([{ opacity: 1 }, { opacity: 1 }], { duration: item.keep, fill: 'both' })
        : null;
    Promise.allSettled([animation.finished, held?.finished]).then(() => {
        el.remove();
        showLabel();
    });
};

// The old top card waits in the pile's own stack, under its cards, so it moves and resizes with the pile for nothing
const animateStay = (item) => {
    const stack = item.pileEl.querySelector('[data-pile-stack]');
    if (!stack) {
        return;
    }
    const el = item.el ?? buildGhost(item.built, item.rect);
    for (const node of [el, ...el.querySelectorAll('[data-flip]')]) {
        node.removeAttribute('data-flip');
    }
    el.style.cssText +=
        ';position:absolute;left:0;top:0;margin:0;transform:none;pointer-events:none';
    if (!item.el) {
        surfaceOf(el)?.style.setProperty('width', '100%');
        surfaceOf(el)?.style.setProperty('height', '100%');
        el.style.cssText += ';width:100%;height:100%';
    }
    stack.prepend(el);
    const held = el.animate([{ opacity: 1 }, { opacity: 1 }], {
        duration: item.keep,
        fill: 'both'
    });
    whenOver(held, () => el.remove());
};

// A flight follows its destination as the board moves under it, a little more of the way as it goes. Places are read
// just after a paint, when layout is worked out and cheap to read, and the flights move in the next frame.
const steering = new Set();
let steerFrame = 0;
let measuring = 0;

const measureFlights = () => {
    measuring = 0;
    for (const flight of steering) {
        if (!flight.el.isConnected) {
            steering.delete(flight);
            continue;
        }
        if (!flight.origin) {
            const [x, y] = getComputedStyle(flight.el).transformOrigin.split(' ').map(parseFloat);
            flight.origin = { x: flight.box.left + x, y: flight.box.top + y };
        }
        flight.place = flight.target();
    }
};

const steerAll = () => {
    steerFrame = 0;
    for (const flight of steering) {
        if (flight.place && flight.el.isConnected) {
            steerTo(flight, flight.place);
        }
    }
    if (steering.size > 0) {
        measuring ||= setTimeout(measureFlights, 0);
        steerFrame = requestAnimationFrame(steerAll);
    }
};

const unmoved = (a, b) =>
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs((a.width ?? 0) - (b.width ?? 0)) < 0.5;

// The scale turns about the flight's transform origin, so the move makes up for how far that shifts its landing box
const steerTo = (flight, place) => {
    const { el, planned, origin, progress } = flight;
    if (!flight.steered && unmoved(place, planned)) {
        return;
    }
    flight.steered = true;
    const share = progress();
    const grown = planned.width && place.width ? place.width / planned.width : 1;
    const scale = 1 + (grown - 1) * share;
    const x = (place.left - planned.left) * share - (scale - 1) * (planned.left - origin.x);
    const y = (place.top - planned.top) * share - (scale - 1) * (planned.top - origin.y);
    el.style.translate = `${x}px ${y}px`;
    el.style.scale = Math.abs(scale - 1) < 0.001 ? '' : String(scale);
};

const steer = (flight) => {
    steering.add({ ...flight });
    measuring ||= setTimeout(measureFlights, 0);
    steerFrame ||= requestAnimationFrame(steerAll);
};
const progressOf = (animation, delay, travel) => () =>
    Math.min(1, Math.max(0, ((animation.currentTime ?? 0) - delay) / travel));

const animateExit = ({ el, rect, duration }) => {
    detach(el, rect);
    const animation = el.animate(
        [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(0.9)' }
        ],
        { duration, easing: 'ease-in', fill: 'forwards' }
    );
    whenOver(animation, () => el.remove());
};

export const keyframesFor = (item) => {
    if (item.type === 'fade') {
        return [
            { opacity: 0, transform: 'scale(0.9)' },
            { opacity: 1, transform: 'scale(1)' }
        ];
    }

    const origin = item.origin
        ? { transformOrigin: `${item.origin.x}px ${item.origin.y}px` }
        : item.size
          ? { transformOrigin: '0 0' }
          : {};
    const size = (scale) => (item.size ? ` scale(${scale})` : '');
    const level = item.nested ? String(item.z ?? 199) : item.travel ? '205' : '200';
    const lifted = { zIndex: item.under ? 'auto' : level };
    const start = {
        ...origin,
        transform: `translate(${item.dx}px, ${item.dy}px) rotate(${item.rotate}deg)${size(item.size)}`,
        ...lifted
    };
    const end = { ...origin, transform: `translate(0, 0) rotate(0deg)${size(1)}`, ...lifted };

    return item.sequential
        ? [{ ...start, opacity: 0, offset: 0 }, { ...start, opacity: 1, offset: 0.001 }, end]
        : [start, end];
};

const restingLevel = 200;
const landingPoint = 0.7;

export const landingFrames = (item, point = landingPoint) =>
    item.type === 'move' && item.travel && !item.nested && !item.under
        ? [
              { zIndex: '205', offset: 0 },
              { zIndex: '205', offset: point, easing: 'steps(1, jump-start)' },
              { zIndex: String(restingLevel), offset: 1 }
          ]
        : null;

// Running flights are never cut short. A card landing inside a clipping area (data-clips) flies as an unmarked
// copy above it, and shows once it lands.
const flyAbove = (el) => {
    if (!el.closest('[data-clips]')) {
        return { target: el, settle: () => {} };
    }
    const copy = el.cloneNode(true);
    for (const node of [copy, ...copy.querySelectorAll('*')]) {
        node.removeAttribute('data-flip');
        node.removeAttribute('data-flip-deck');
    }
    copy.dataset.flipCopy = el.dataset.flip;
    const from = rectOf(el);
    detach(copy, { ...from, scale: cardScaleOf(el) });
    el.style.visibility = 'hidden';
    return {
        target: copy,
        from,
        settle: () => {
            const running = () =>
                endingAnimations(copy).filter((animation) => animation.playState !== 'finished');
            const done = () =>
                running().length > 0
                    ? Promise.allSettled(running().map((a) => a.finished)).then(done)
                    : Promise.resolve();
            return done().then(() => {
                copy.remove();
                el.style.visibility = '';
            });
        }
    };
};

// A duplicate rests behind its card, which its copy above the board cannot: the card makes the same move under the
// copy, which goes as the card drops to its resting level
const handOver = (copy, item, { duration, easing }) => {
    const { el } = item;
    el.style.visibility = '';
    const options = { id: 'flip', duration, easing, delay: item.delay, fill: 'backwards' };
    el.animate(keyframesFor(item), options);
    el.animate(landingFrames(item), options);
    liftCard(el, item);
    copy.animate(
        [
            { visibility: 'visible', offset: 0 },
            { visibility: 'visible', offset: landingPoint, easing: 'steps(1, jump-start)' },
            { visibility: 'hidden', offset: 1 }
        ],
        { duration, delay: item.delay, easing, fill: 'forwards' }
    );
};

const settledFlight = (el) =>
    Promise.allSettled(endingAnimations(el).map((animation) => animation.finished));

const flights = new Map();
const staleAfter = 3000;

const handBack = (uuid, flight) => {
    const card = document.querySelector(`[data-flip="${CSS.escape(uuid)}"]:not([data-flip-copy])`);
    const from = surfaceOf(flight.copy);
    const to = card && surfaceOf(card);
    if (to) {
        for (const animation of from?.getAnimations() ?? []) {
            if (animation.playState !== 'running') {
                continue;
            }
            const moved = to.animate(animation.effect.getKeyframes(), {
                ...animation.effect.getTiming(),
                id: 'flip-glow'
            });
            moved.currentTime = animation.currentTime;
        }
        card.style.visibility = '';
    }
    flight.copy.remove();
    flights.delete(uuid);
};

const landedCopies = () => {
    const now = performance.now();
    for (const [uuid, flight] of flights) {
        if (flight.copy?.isConnected && now >= flight.land) {
            handBack(uuid, flight);
        }
    }
};

const inFlight = () => {
    const now = performance.now();
    for (const [uuid, flight] of flights) {
        // A copy gone some other way, or long overdue, no longer holds its card
        const stale = flight.copy && (!flight.copy.isConnected || now > flight.land + staleAfter);
        if (flight.end <= now || stale) {
            flights.delete(uuid);
        }
    }
    return new Set(flights.keys());
};

export const playPendingFlip = (root = document) => {
    const before = pending;
    pending = null;
    const taken = [...claimed];
    claimed.clear();
    if (!before || motionOff()) {
        return;
    }

    landedCopies();
    const flying = inFlight();
    root.querySelectorAll('[data-flip]').forEach((el) => {
        if (flying.has(el.dataset.flip)) {
            return;
        }
        el.getAnimations({ subtree: true })
            .filter((animation) => animation.id === 'flip')
            .forEach((animation) => animation.cancel());
    });

    const after = measureCards(root, false);
    if (landInPopup && after.has(landInPopup)) {
        landInPopup = null;
    }
    const left = new Map(deckLeft);
    for (const uuid of [ignored, ...flying, ...taken]) {
        before.delete(uuid);
        after.delete(uuid);
        left.delete(uuid);
    }

    const plan = planFlip({ before, after, decks: measureDecks(root), findPile, deckLeft: left });
    if (plan.length === 0 || plan.length > flipConfig.maxAnimated) {
        return;
    }

    drawHoldUntil = Math.max(drawHoldUntil, performance.now() + holdAfterReturns(plan));
    for (const item of scheduleFlip(plan)) {
        if (item.type === 'exit') {
            animateExit(item);
            continue;
        }
        if (item.type === 'ghost') {
            animateGhost(item);
            continue;
        }
        if (item.type === 'stay') {
            animateStay(item);
            continue;
        }
        if (item.type === 'turn') {
            turnInPlace(item);
            continue;
        }

        const slap =
            item.type === 'move' && item.travel && !item.nested && slapsInto(item.toSource);
        const duration = slap ? slapTotal : item.duration;
        const easing = slap ? 'linear' : (item.easing ?? flipConfig.easing);
        const flies = item.type === 'move' && item.travel && !item.nested;
        const { target, settle, from } = flies
            ? flyAbove(item.el)
            : { target: item.el, settle: () => null };
        const showLabel = flies ? holdLabel(labelOf(item.el)) : () => {};
        const motion = target.animate(slap ? slapKeyframes(item) : keyframesFor(item), {
            id: 'flip',
            duration,
            easing,
            delay: item.delay,
            fill: 'backwards'
        });
        // A duplicate's own card moves under its copy, so the copy has nothing still to follow
        if (from && item.toSource !== 'duplicate') {
            steer({
                el: target,
                box: from,
                planned: from,
                target: () => placeOf(item.uuid, item.el),
                progress: progressOf(motion, item.delay, slap ? slapConfig.move : duration)
            });
        }

        if (item.turnFrom) {
            turnFace(target, {
                from: item.turnFrom,
                node: item.turnNode,
                delay: item.delay,
                duration: slap ? slapConfig.move : duration
            });
        }

        if (flies) {
            landHighlight(target, { delay: item.delay, duration, reveal: item.reveal });
        } else if (item.turnFrom) {
            turnHighlight(target, { delay: item.delay, duration, reveal: item.reveal });
        }

        if (flies) {
            const land = performance.now() + item.delay + duration;
            const flight = {
                end: target === item.el ? land : Infinity,
                land,
                copy: target === item.el ? null : target
            };
            flights.set(item.uuid, flight);
            if (slap) {
                bounceCard(target, item);
            } else {
                liftCard(target, item);
            }
        }

        const landing = landingFrames(item, slap ? slapShare * 0.85 : undefined);
        if (landing) {
            target.animate(landing, {
                id: 'flip',
                duration,
                easing,
                delay: item.delay,
                fill: 'backwards'
            });
        }
        if (target !== item.el && item.toSource === 'duplicate') {
            handOver(target, item, { duration, easing });
        }
        const landed = () => {
            if (target !== item.el && flights.get(item.uuid)?.copy === target) {
                flights.delete(item.uuid);
            }
            showLabel();
        };
        (settle() ?? settledFlight(target)).then(landed, landed);
    }
};

// The card that a copy flies to: the same element, or the one that has replaced it since
const placeOf = (uuid, el) => {
    const card = el.isConnected
        ? el
        : [...document.querySelectorAll(`[data-flip="${CSS.escape(uuid)}"]`)].find(
              (each) => !each.closest('[data-popup]') && !leaving(each)
          );
    return card ? rectOf(card) : null;
};
