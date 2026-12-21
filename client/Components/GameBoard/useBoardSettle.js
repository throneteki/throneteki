import { useLayoutEffect } from 'react';
import { boardSettled, holdUntilSettled } from '../../flip';
import { forgetBoard, showBoard } from '../../counterMemory';

const longestSettle = 1500;
const settledFor = 200;

const layoutOf = (area) => {
    const box = area.getBoundingClientRect();
    const cards = [...area.querySelectorAll('[data-flip]')].map((card) => {
        const rect = card.getBoundingClientRect();
        return `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.width)}`;
    });
    return `${Math.round(box.width)}x${Math.round(box.height)}|${cards.join(';')}`;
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
        let frame = null;
        const settle = () => {
            cancelAnimationFrame(frame);
            clearTimeout(cap);
            boardSettled();
            showBoard();
        };
        const check = () => {
            const now = performance.now();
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
