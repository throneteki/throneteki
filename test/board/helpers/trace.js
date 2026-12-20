// Records, on every frame, where each card is drawn: the card itself, a copy flying for it (data-flip-copy) or a
// card flying away from the board, with its pile or zone and whether it can be seen. Pairs of cards also record which
// is drawn on top where they overlap.
const record = ({ pairs, until }) => {
    const surfaceOf = (el) =>
        el.querySelector('[data-flip-slot] > [data-card-surface]') ||
        el.querySelector(':scope > [data-card-surface]');
    const seen = (el) =>
        el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !el.closest('[data-popup]');
    const entriesOf = (uuid) =>
        [
            ...document.querySelectorAll(
                `[data-flip="${CSS.escape(uuid)}"], [data-flip-copy="${CSS.escape(uuid)}"]`
            )
        ].filter((el) => !el.parentElement?.closest(`[data-flip="${CSS.escape(uuid)}"]`));
    const onTop = ([a, b]) => {
        const surface = (uuid) => entriesOf(uuid).filter(seen).map(surfaceOf).find(Boolean);
        const first = surface(a);
        const second = surface(b);
        if (!first || !second) {
            return null;
        }
        const one = first.getBoundingClientRect();
        const two = second.getBoundingClientRect();
        const left = Math.max(one.left, two.left);
        const right = Math.min(one.right, two.right);
        const top = Math.max(one.top, two.top);
        const bottom = Math.min(one.bottom, two.bottom);
        if (right - left < 4 || bottom - top < 4) {
            return null;
        }
        const hit = document
            .elementsFromPoint((left + right) / 2, (top + bottom) / 2)
            .find((el) => first.contains(el) || second.contains(el));
        return hit ? (first.contains(hit) ? a : b) : null;
    };

    const frames = [];
    const start = performance.now();
    window.__trace = frames;
    return new Promise((resolve) => {
        const sample = () => {
            const time = performance.now() - start;
            const cards = {};
            for (const el of document.querySelectorAll('[data-flip], [data-flip-copy]')) {
                const uuid = el.dataset.flipCopy || el.dataset.flip;
                const surface = surfaceOf(el);
                if (!surface || el.parentElement?.closest(`[data-flip="${CSS.escape(uuid)}"]`)) {
                    continue;
                }
                const rect = surface.getBoundingClientRect();
                (cards[uuid] ??= []).push({
                    copy: !!el.dataset.flipCopy,
                    source: el.dataset.flipSource,
                    visible: seen(el),
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height
                });
            }
            frames.push({
                time,
                cards,
                above: Object.fromEntries(pairs.map((pair) => [pair.join('|'), onTop(pair)]))
            });
            if (time < until) {
                requestAnimationFrame(sample);
            } else {
                resolve(frames);
            }
        };
        requestAnimationFrame(sample);
    });
};

// Starts recording, runs the change, and returns the frames recorded for the given time
export const traceDuring = async (page, change, { pairs = [], until = 3000 } = {}) => {
    const recording = page.evaluate(record, { pairs, until });
    await change();
    return recording;
};

const shown = (frame, uuid) => (frame.cards[uuid] ?? []).filter((entry) => entry.visible);

// Where each frame draws the card: its one visible entry, or the visible entry closest to where it was drawn last
export const pathOf = (frames, uuid) => {
    let last = null;
    return frames.map((frame) => {
        const entries = shown(frame, uuid);
        if (entries.length === 0) {
            return { time: frame.time, entry: null };
        }
        const entry = last
            ? entries.reduce((best, next) =>
                  Math.hypot(next.x - last.x, next.y - last.y) <
                  Math.hypot(best.x - last.x, best.y - last.y)
                      ? next
                      : best
              )
            : entries[0];
        last = entry;
        return { time: frame.time, entry };
    });
};

// A card that is still and then covers a long way in one frame, far more than in the next, has been drawn somewhere it
// never travelled through: a moving card slows over several frames
export const jumpsOf = (frames, uuid, { still = 0.5, jump = 8 } = {}) => {
    const path = pathOf(frames, uuid);
    const step = (index) => {
        const before = path[index - 1]?.entry;
        const now = path[index]?.entry;
        return before && now ? Math.hypot(now.x - before.x, now.y - before.y) : null;
    };
    const jumps = [];
    for (let index = 2; index < path.length - 1; index++) {
        const moved = step(index);
        if (
            moved !== null &&
            moved > jump &&
            step(index - 1) !== null &&
            step(index - 1) < still &&
            step(index + 1) !== null &&
            step(index + 1) < moved / 4
        ) {
            jumps.push({
                time: Math.round(path[index].time),
                from: {
                    x: Math.round(path[index - 1].entry.x),
                    y: Math.round(path[index - 1].entry.y)
                },
                to: { x: Math.round(path[index].entry.x), y: Math.round(path[index].entry.y) }
            });
        }
    }
    return jumps;
};

// Whether the card is drawn on screen in any frame
export const seenIn = (frames, uuid) => frames.some((frame) => shown(frame, uuid).length > 0);

// When the card first moves from where it was at the start, in milliseconds
export const firstMove = (frames, uuid, { from = 1 } = {}) => {
    const path = pathOf(frames, uuid).filter((point) => point.entry);
    const start = path[0]?.entry;
    const moved = path.find(
        (point) => Math.hypot(point.entry.x - start.x, point.entry.y - start.y) > from
    );
    return moved ? Math.round(moved.time) : null;
};

// How long the card is drawn, still, in the given pile or zone, in milliseconds
export const restIn = (frames, uuid, source, { still = 0.5 } = {}) => {
    const path = pathOf(frames, uuid);
    let longest = 0;
    let since = null;
    for (let index = 1; index < path.length; index++) {
        const before = path[index - 1].entry;
        const now = path[index].entry;
        const resting =
            now?.source === source &&
            before &&
            Math.hypot(now.x - before.x, now.y - before.y) < still;
        if (resting) {
            since ??= path[index - 1].time;
            longest = Math.max(longest, path[index].time - since);
        } else {
            since = null;
        }
    }
    return Math.round(longest);
};

// The frames in which a card is drawn above another where they overlap
export const framesAbove = (frames, upper, lower) =>
    frames
        .filter(
            (frame) =>
                frame.above[`${upper}|${lower}`] === upper ||
                frame.above[`${lower}|${upper}`] === upper
        )
        .map((frame) => Math.round(frame.time));

// When the card is first drawn near where it is drawn last, as it reaches where it ends up
export const arrivedAt = (frames, uuid, { near = 6 } = {}) => {
    const path = pathOf(frames, uuid).filter((point) => point.entry);
    const end = path.at(-1)?.entry;
    const at =
        end &&
        path.find((point) => Math.hypot(point.entry.x - end.x, point.entry.y - end.y) <= near);
    return at ? Math.round(at.time) : null;
};
