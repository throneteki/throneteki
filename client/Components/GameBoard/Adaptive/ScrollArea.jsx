import React, { useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { AnimatePresence, motion } from 'framer-motion';
import { motionOff } from '../../../flip';

const edge = 2;

const hints = {
    start: {
        y: ['inset-x-0 top-0 h-3 bg-linear-to-b', 'inset-x-0 top-0 h-px'],
        x: ['inset-y-0 left-0 w-3 bg-linear-to-r', 'inset-y-0 left-0 w-px']
    },
    end: {
        y: ['inset-x-0 bottom-0 h-3 bg-linear-to-t', 'inset-x-0 bottom-0 h-px'],
        x: ['inset-y-0 right-0 w-3 bg-linear-to-l', 'inset-y-0 right-0 w-px']
    }
};

const insetAt = {
    y: {
        start: { top: 'var(--board-hint-top, 0px)' },
        end: { bottom: 'var(--board-hint-bottom, 0px)' }
    },
    x: {
        start: { top: 'var(--board-hint-top, 0px)', bottom: 'var(--board-hint-bottom, 0px)' },
        end: { top: 'var(--board-hint-top, 0px)', bottom: 'var(--board-hint-bottom, 0px)' }
    }
};
const MoreHint = ({ show, choose, end, axis }) => {
    const [place, line] = hints[end][axis];
    const kind = !show ? null : choose ? 'choose' : 'more';
    return (
        <AnimatePresence initial={false}>
            {kind && (
                <motion.div
                    key={kind}
                    aria-hidden
                    data-more-hint={kind}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: motionOff() ? 0 : 0.25, ease: 'easeOut' }}
                    style={insetAt[axis][end]}
                    className={classNames(
                        'pointer-events-none absolute z-240 to-transparent',
                        kind === 'choose' ? 'from-select/20' : 'from-black/50',
                        place
                    )}
                >
                    <span
                        className={classNames(
                            'absolute',
                            kind === 'choose'
                                ? 'ring-selectable bg-select [--ring-scale:1]'
                                : 'bg-gold shadow-[0_0_6px_1px_rgba(201,164,92,0.7)]',
                            line
                        )}
                    />
                </motion.div>
            )}
        </AnimatePresence>
    );
};

const useChoicesPast = (ref, contentRef) => {
    const [past, setPast] = useState({});
    useLayoutEffect(() => {
        const area = ref.current;
        const content = contentRef.current;
        if (!area || !content) {
            return;
        }
        let frame = null;
        const check = () => {
            frame = null;
            const view = area.getBoundingClientRect();
            const next = { left: false, right: false, top: false, bottom: false };
            content.querySelectorAll('.ring-selectable').forEach((card) => {
                const box = card.getBoundingClientRect();
                if (box.width === 0 && box.height === 0) {
                    return;
                }
                const x = box.left + box.width / 2;
                const y = box.top + box.height / 2;
                next.left ||= x < view.left;
                next.right ||= x > view.right;
                next.top ||= y < view.top;
                next.bottom ||= y > view.bottom;
            });
            setPast((current) =>
                Object.keys(next).every((side) => !!current[side] === next[side]) ? current : next
            );
        };
        const soon = () => {
            frame ??= requestAnimationFrame(check);
        };
        check();
        const observer = new ResizeObserver(soon);
        observer.observe(area);
        observer.observe(content);
        const selectable = (classes) => /(^|\s)ring-selectable(\s|$)/.test(classes ?? '');
        const mutations = new MutationObserver((records) => {
            if (
                records.some(
                    (record) =>
                        record.type === 'childList' ||
                        selectable(record.oldValue) !==
                            selectable(record.target.getAttribute('class'))
                )
            ) {
                soon();
            }
        });
        mutations.observe(content, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['class'],
            attributeOldValue: true
        });
        area.addEventListener('scroll', soon, { passive: true });
        return () => {
            observer.disconnect();
            mutations.disconnect();
            area.removeEventListener('scroll', soon);
            if (frame !== null) {
                cancelAnimationFrame(frame);
            }
        };
    }, [ref, contentRef]);
    return past;
};

const sides = {
    x: { start: 'left', end: 'right' },
    y: { start: 'top', end: 'bottom' }
};

const useScrollEdges = (ref, axis, contentRef) => {
    const [more, setMore] = useState({ start: false, end: false });
    useLayoutEffect(() => {
        const area = ref.current;
        if (!area) {
            return;
        }
        const show = () => {
            const at = axis === 'x' ? area.scrollLeft : area.scrollTop;
            const size = axis === 'x' ? area.clientWidth : area.clientHeight;
            const total = axis === 'x' ? area.scrollWidth : area.scrollHeight;
            const start = at > edge;
            const end = at + size < total - edge;
            setMore((current) =>
                current.start === start && current.end === end ? current : { start, end }
            );
        };
        show();
        const observer = new ResizeObserver(show);
        observer.observe(area);
        const content = contentRef?.current;
        [...(content ? [content] : area.children)].forEach((child) => observer.observe(child));
        const mutations = content ? null : new MutationObserver(show);
        mutations?.observe(area, { childList: true, subtree: true });
        area.addEventListener('scroll', show, { passive: true });
        return () => {
            observer.disconnect();
            mutations?.disconnect();
            area.removeEventListener('scroll', show);
        };
    }, [ref, axis, contentRef]);
    return more;
};

// The native scrollbar stays hidden because on Windows it would take room from the board
const SidewaysThumb = ({ areaRef, contentRef }) => {
    const [thumb, setThumb] = useState(null);
    const drag = useRef(null);
    useLayoutEffect(() => {
        const area = areaRef.current;
        if (!area) {
            return;
        }
        const measure = () => {
            const { scrollLeft, scrollWidth, clientWidth } = area;
            const next =
                scrollWidth > clientWidth + edge
                    ? { left: scrollLeft / scrollWidth, width: clientWidth / scrollWidth }
                    : null;
            setThumb((current) =>
                current?.left === next?.left && current?.width === next?.width ? current : next
            );
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(area);
        if (contentRef.current) {
            observer.observe(contentRef.current);
        }
        area.addEventListener('scroll', measure, { passive: true });
        return () => {
            observer.disconnect();
            area.removeEventListener('scroll', measure);
        };
    }, [areaRef, contentRef]);

    if (!thumb) {
        return null;
    }

    const onPointerDown = (event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, scrollLeft: areaRef.current.scrollLeft };
    };
    const onPointerMove = (event) => {
        const area = areaRef.current;
        if (!drag.current || !area) {
            return;
        }
        area.scrollLeft =
            drag.current.scrollLeft +
            ((event.clientX - drag.current.x) * area.scrollWidth) / area.clientWidth;
    };
    const onPointerUp = () => {
        drag.current = null;
    };

    return (
        <div
            aria-hidden
            className='pointer-events-none absolute inset-x-0 z-241 hidden h-2 pointer-fine:block'
            style={{ bottom: 'var(--board-hint-bottom, 0px)' }}
        >
            <div
                className='pointer-events-auto absolute inset-y-0.5 cursor-grab rounded-full bg-gold-line transition-colors hover:bg-gold active:cursor-grabbing'
                style={{ left: `${thumb.left * 100}%`, width: `${thumb.width * 100}%` }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            />
        </div>
    );
};

const ScrollArea = ({ anchor = 'start', axis = 'y', className, contentClassName, children }) => {
    const ref = useRef(null);
    const contentRef = useRef(null);
    useLayoutEffect(() => {
        const area = ref.current;
        const content = contentRef.current;
        if (!area || !content || axis === 'y') {
            return;
        }
        const measure = () =>
            content.style.setProperty('--scroll-view-width', `${area.clientWidth}px`);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(area);
        return () => observer.disconnect();
    }, [axis]);
    const pinned = useRef(true);
    const sideways = axis === 'x';
    const across = useScrollEdges(ref, 'x', contentRef);
    const down = useScrollEdges(ref, 'y', contentRef);
    const choices = useChoicesPast(ref, contentRef);
    const edges = {
        x: axis === 'y' ? null : across,
        y: axis === 'x' ? null : down
    };

    useLayoutEffect(() => {
        const area = ref.current;
        if (!area || anchor !== 'end') {
            return;
        }
        const along = sideways ? 'scrollLeft' : 'scrollTop';
        // Where it last scrolled itself to. Its scroll event comes later, by when what it holds may have grown, so
        // that event is not taken as being scrolled away from the end: it catches up instead.
        let ownScroll = null;
        // Only when not at the end already: setting it at all would stop a smooth scroll along the other axis
        const keep = () => {
            const end = sideways
                ? area.scrollWidth - area.clientWidth
                : area.scrollHeight - area.clientHeight;
            if (pinned.current && Math.abs(area[along] - end) >= 1) {
                area[along] = end;
                ownScroll = area[along];
            }
        };
        const onScroll = () => {
            const at = area[along];
            if (ownScroll !== null && Math.abs(at - ownScroll) < 1) {
                keep();
                return;
            }
            ownScroll = null;
            const size = sideways ? area.clientWidth : area.clientHeight;
            const total = sideways ? area.scrollWidth : area.scrollHeight;
            pinned.current = at + size >= total - edge;
        };
        keep();
        const observer = new ResizeObserver(keep);
        observer.observe(area);
        if (contentRef.current) {
            observer.observe(contentRef.current);
        }
        area.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            observer.disconnect();
            area.removeEventListener('scroll', onScroll);
        };
    }, [anchor, sideways]);

    return (
        <div className={classNames('relative min-h-0 min-w-0', className)}>
            <div
                ref={ref}
                data-clips=''
                // Scroll stops at its ends only along the axes it scrolls, so a swipe the other way carries on to the
                // area around it (the board scrolling sideways around a play area that scrolls up and down)
                className={classNames('h-full w-full [scrollbar-width:none]', {
                    'overflow-x-auto overflow-y-hidden overscroll-x-contain': axis === 'x',
                    'overflow-y-auto overflow-x-hidden overscroll-y-contain': axis === 'y',
                    'overflow-auto overscroll-contain': axis === 'both'
                })}
            >
                <div
                    ref={contentRef}
                    className={classNames(
                        'flex',
                        {
                            'h-full w-max min-w-full': axis === 'x',
                            'min-h-full': axis === 'y',
                            'min-h-full w-max min-w-full': axis === 'both'
                        },
                        contentClassName
                    )}
                >
                    {children}
                </div>
            </div>
            {axis !== 'y' && <SidewaysThumb areaRef={ref} contentRef={contentRef} />}
            {['x', 'y'].map((along) =>
                ['start', 'end'].map((end) => (
                    <MoreHint
                        key={along + end}
                        show={!!edges[along]?.[end]}
                        choose={!!choices[sides[along][end]]}
                        end={end}
                        axis={along}
                    />
                ))
            )}
        </div>
    );
};

export default ScrollArea;
