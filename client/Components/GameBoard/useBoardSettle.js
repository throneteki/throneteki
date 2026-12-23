import { useLayoutEffect } from 'react';
import { boardSettled, holdUntilSettled } from '../../flip';
import { forgetBoard, showBoard } from '../../counterMemory';

const longestSettle = 1500;
const settledFor = 200;
const checkEvery = 50;
const sampledCards = 8;

// A sample is enough, as a change of size or scale moves the cards all across the board
export const layoutOf = (area) => {
    const box = area.getBoundingClientRect();
    const cards = area.querySelectorAll('[data-flip]');
    const step = Math.max(1, Math.ceil(cards.length / sampledCards));
    const sampled = [];
    for (let index = 0; index < cards.length; index += step) {
        sampled.push(cards[index]);
    }
    if (cards.length > 0 && sampled.at(-1) !== cards[cards.length - 1]) {
        sampled.push(cards[cards.length - 1]);
    }
    const places = sampled.map((card) => {
        const rect = card.getBoundingClientRect();
        return `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.width)}`;
    });
    return `${Math.round(box.width)}x${Math.round(box.height)}|${cards.length}|${places.join(';')}`;
};

// The board lays itself out over its first frames (its size, scale and fonts), and cards moved meanwhile would fly
// from places they never were, so their animations wait until it has stopped changing
export const useBoardSettle = (started, areaRef) => {
    useLayoutEffect(() => {
        if (!started) {
            return;
        }
        holdUntilSettled(longestSettle);
        const begun = performance.now();
        let last = null;
        let quietSince = begun;
        let checkedAt = -Infinity;
        let frame = null;
        const settle = () => {
            cancelAnimationFrame(frame);
            clearTimeout(cap);
            boardSettled();
            showBoard();
        };
        const check = () => {
            const now = performance.now();
            if (now - checkedAt < checkEvery) {
                frame = requestAnimationFrame(check);
                return;
            }
            checkedAt = now;
            const layout = areaRef.current ? layoutOf(areaRef.current) : null;
            if (layout !== last) {
                last = layout;
                quietSince = now;
            }
            if (now - quietSince >= settledFor && document.fonts?.status !== 'loading') {
                settle();
                return;
            }
            frame = requestAnimationFrame(check);
        };
        // Frames stop in a hidden tab, so the longest wait has its own timer
        const cap = setTimeout(settle, Math.max(0, longestSettle - (performance.now() - begun)));
        frame = requestAnimationFrame(check);
        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(cap);
            boardSettled();
            forgetBoard();
        };
    }, [started, areaRef]);
};
