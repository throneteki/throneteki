import { useCallback, useEffect, useState } from 'react';
import { motionOff } from '../../../flip';

const insetsOf = (table) => {
    const width = (end) => table.querySelector(`[data-table-cover='${end}']`)?.offsetWidth ?? 0;
    return { left: width('left'), right: width('right') };
};

const scrollFor = (scroller, seat, insets) => {
    const view = scroller.getBoundingClientRect();
    const board = seat.getBoundingClientRect();
    const left = view.left + insets.left;
    const right = view.right - insets.right;
    const along = (start, end, from, to) => {
        if (end - start > to - from || start < from) {
            return start - from;
        }
        return end > to ? end - to : 0;
    };
    return {
        left: along(board.left, board.right, left, right),
        top: along(board.top, board.bottom, view.top, view.bottom)
    };
};

const useAutoFollow = ({ boardRef, target, active, enabled, waiting }) => {
    const [scrolled, setScrolled] = useState(false);
    const [manual, setManual] = useState(false);
    const paused = scrolled || manual;

    useEffect(() => {
        setScrolled(false);
    }, [active]);

    const scrollerOf = useCallback(
        () => boardRef.current?.querySelector('[data-board-scroll] > div > [data-clips]'),
        [boardRef]
    );

    const follow = useCallback(() => {
        const scroller = scrollerOf();
        const table = scroller?.querySelector('[data-melee-table]');
        const seat = target && table?.querySelector(`[data-seat="${CSS.escape(target)}"]`);
        if (!seat) {
            return;
        }
        const by = scrollFor(scroller, seat, insetsOf(table));
        const left = Math.abs(by.left) > 2 ? by.left : 0;
        const top = Math.abs(by.top) > 2 ? by.top : 0;
        if (!left && !top) {
            return;
        }
        scroller.scrollBy({
            left,
            top,
            behavior: motionOff() ? 'auto' : 'smooth'
        });
    }, [scrollerOf, target]);

    useEffect(() => {
        if (!enabled || paused || waiting) {
            return;
        }
        follow();
        const seat =
            target &&
            scrollerOf()?.querySelector(`[data-melee-table] [data-seat="${CSS.escape(target)}"]`);
        if (!seat) {
            return;
        }
        const observer = new ResizeObserver(() => follow());
        observer.observe(seat);
        return () => observer.disconnect();
    }, [enabled, paused, waiting, follow, target, scrollerOf]);

    useEffect(() => {
        const scroller = scrollerOf();
        if (!enabled || !scroller) {
            return;
        }
        const byHand = () => setScrolled(true);
        const keys = (event) => {
            if (
                ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(
                    event.key
                )
            ) {
                byHand();
            }
        };
        scroller.addEventListener('wheel', byHand, { passive: true });
        scroller.addEventListener('touchmove', byHand, { passive: true });
        scroller.addEventListener('keydown', keys);
        return () => {
            scroller.removeEventListener('wheel', byHand);
            scroller.removeEventListener('touchmove', byHand);
            scroller.removeEventListener('keydown', keys);
        };
    }, [enabled, scrollerOf]);

    const resume = useCallback(() => {
        setScrolled(false);
        setManual(false);
        follow();
    }, [follow]);
    const stop = useCallback(() => setManual(true), []);

    return { paused: enabled && paused, resume, stop };
};

export default useAutoFollow;
