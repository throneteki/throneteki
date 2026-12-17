import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import classNames from 'classnames';
import Button from '../../Site/Button';
import { AnimatePresence, motion } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faChevronUp,
    faForwardStep,
    faHandPointer,
    faXmark
} from '@fortawesome/free-solid-svg-icons';
import ThronesIcon from '../ThronesIcon';
import CardHoverable from '../../Images/CardHoverable';
import { PromptControls, usePromptActions } from '../usePromptActions';
import { getButtonShortcutLabel } from '../keyboardShortcuts';
import PhaseRoll from './PhaseRoll';
import { chipClass } from './chipClass';
import PendingSpinner from './PendingSpinner';
import WaitingChip, { WaitingRow } from '../WaitingChip';
import { useWaitingForServer } from '../serverWait';
import { motionOff, motionSettingOff } from '../../../flip';
import Messages from '../Messages';
import { logTiming, useLogFeed } from './useLogFeed';

const LogText = ({ entry, hurry, onHold }) => {
    const boxRef = useRef(null);
    const textRef = useRef(null);
    const run = useRef(null);
    const hurryRef = useRef(hurry);
    hurryRef.current = hurry;
    // Measured and scrolled once per line: being held gives the line a new entry, which must not start it again
    const { id } = entry;
    useLayoutEffect(() => {
        const box = boxRef.current;
        const text = textRef.current;
        if (!box || !text) {
            return;
        }
        const over = text.scrollWidth - box.clientWidth;
        // Set on the element, not in state, so the line is not drawn again as it fades (.log-fade in board.css)
        const fade = (edge, on) => box.toggleAttribute(`data-fade-${edge}`, on);
        fade('start', false);
        fade('end', over > 1);
        if (over <= 1 || motionOff()) {
            return;
        }
        const hurried = hurryRef.current;
        const pause = hurried ? logTiming.queuedScrollPause : logTiming.scrollPause;
        const speed = hurried ? logTiming.queuedScrollSpeed : logTiming.scrollSpeed;
        const duration = (over / speed) * 1000;
        onHold(id, pause + duration + pause);
        const animation = text.animate(
            [{ transform: 'translateX(0)' }, { transform: `translateX(${-over}px)` }],
            { duration, delay: pause, easing: 'linear', fill: 'forwards' }
        );
        run.current = { animation, start: performance.now(), pause, duration, hurried };
        let frame = requestAnimationFrame(function moving() {
            if (animation.currentTime >= pause) {
                fade('start', true);
            } else {
                frame = requestAnimationFrame(moving);
            }
        });
        animation.finished.then(() => fade('end', false)).catch(() => {});
        return () => {
            cancelAnimationFrame(frame);
            animation.cancel();
            run.current = null;
        };
    }, [id, onHold]);

    useEffect(() => {
        const current = run.current;
        if (!hurry || !current || current.hurried) {
            return;
        }
        current.hurried = true;
        const elapsed = performance.now() - current.start;
        const left = current.pause + current.duration - elapsed;
        if (left <= 0) {
            return;
        }
        const rate = logTiming.queuedScrollSpeed / logTiming.scrollSpeed;
        current.animation.updatePlaybackRate(rate);
        onHold(id, elapsed + left / rate + logTiming.queuedScrollPause);
    }, [hurry, id, onHold]);

    return (
        <div ref={boxRef} className='log-fade min-w-0 flex-1 overflow-hidden'>
            <div ref={textRef} className='mx-auto w-max whitespace-nowrap leading-normal'>
                <Messages messages={[entry.message]} compact />
            </div>
        </div>
    );
};

const skipClass = 'flex h-full items-center px-1.5 text-[--spacing(2.75)] leading-none';

const PhaseOrLog = ({ phase, feed, className }) => (
    <div className={classNames('relative', className)}>
        <PhaseRoll
            phase={phase}
            className={classNames('w-full transition-opacity duration-300', {
                'opacity-0': feed.current
            })}
        />
        <AnimatePresence initial={false}>
            {feed.current && (
                <motion.div
                    key={feed.current.id}
                    data-log-line=''
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: logTiming.fade / 1000, ease: 'easeInOut' }}
                    className='absolute inset-0 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center'
                >
                    <span aria-hidden className={classNames(skipClass, 'invisible')}>
                        <FontAwesomeIcon icon={faForwardStep} />
                    </span>
                    <button
                        type='button'
                        title='Next'
                        onClick={feed.skip}
                        className='flex h-full min-w-0 items-center text-center text-xs leading-none text-foreground'
                    >
                        <LogText entry={feed.current} hurry={feed.queued > 0} onHold={feed.hold} />
                    </button>
                    <button
                        type='button'
                        data-log-skip=''
                        title='Skip this line'
                        onClick={feed.skip}
                        className={classNames(
                            skipClass,
                            'rounded text-ink-faint hover:text-ink-faint'
                        )}
                    >
                        <span className='relative'>
                            <FontAwesomeIcon icon={faForwardStep} />
                            {feed.queued > 0 && (
                                <span
                                    data-log-queued=''
                                    className='absolute -right-2 -top-2 flex h-3 min-w-3 items-center justify-center rounded-full bg-quiet-hover px-0.5 text-[--spacing(2)] font-bold leading-none text-foreground'
                                >
                                    {feed.queued > 99 ? '99+' : feed.queued}
                                </span>
                            )}
                        </span>
                    </button>
                </motion.div>
            )}
        </AnimatePresence>
    </div>
);

const inputControls = ['card-name', 'trait-name', 'select-from-values'];
const isInlineControl = (control) => control.type === 'response-delay';

const eachCard = function* (player) {
    for (const pile of Object.values(player?.cardPiles || {})) {
        for (const card of pile || []) {
            yield card;
            yield* card.attachments || [];
            yield* card.dupes || [];
            yield* card.childCards || [];
        }
    }
    for (const card of [
        player?.activePlot,
        player?.faction,
        player?.title,
        ...(player?.agendas || [])
    ]) {
        if (card) {
            yield card;
        }
    }
};

const useSelection = (active) => {
    const players = useSelector((state) => state.lobby.currentGame?.players);
    return useMemo(() => {
        if (!active) {
            return null;
        }
        let selectable = 0;
        let selected = 0;
        for (const player of Object.values(players || {})) {
            for (const card of eachCard(player)) {
                selectable += card.selectable ? 1 : 0;
                selected += card.selected ? 1 : 0;
            }
        }
        return selectable > 0 || selected > 0 ? { selectable, selected } : null;
    }, [active, players]);
};

const Chip = ({ button, onPress, fullWidth = false, shortcut }) => {
    const chip = (
        <Button
            type='button'
            size='sm'
            variant='outline'
            className={classNames(
                chipClass(button.cancel),
                'relative',
                button.icon && 'gap-2',
                fullWidth ? 'h-9 w-full' : 'h-7',
                (shortcut || (button.pending && fullWidth)) && 'px-6'
            )}
            onPress={(event) => onPress(event, button)}
            isDisabled={button.disabled}
        >
            {button.icon && (
                <ThronesIcon
                    icon={button.icon}
                    withBackground
                    noSize={false}
                    className='flex! size-[--spacing(5.6)]! shrink-0 items-center justify-center rounded-full text-[--spacing(3)] leading-none!'
                />
            )}
            {shortcut && (
                <kbd className='pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-sans text-[--spacing(2.5)] font-normal opacity-60'>
                    {shortcut}
                </kbd>
            )}
            <span className='truncate leading-normal'>{button.text}</span>
            <PendingSpinner pending={button.pending} corner={!fullWidth} />
        </Button>
    );
    return button.card ? (
        <CardHoverable code={button.card.code} art={button.card.art}>
            {chip}
        </CardHoverable>
    ) : (
        chip
    );
};

const ChipRows = ({ buttons, stacked = false, shortcuts = false, fill = true, onPress }) => (
    <div
        data-prompt-chips=''
        className={classNames(
            'flex min-w-0 gap-1',
            fill ? 'flex-1' : 'shrink-0',
            stacked
                ? 'max-h-[60dvh] flex-col overflow-y-auto *:shrink-0'
                : 'flex-wrap justify-center'
        )}
    >
        {buttons.map((button, index) => (
            <Chip
                key={index}
                button={button}
                onPress={onPress}
                fullWidth={stacked}
                shortcut={shortcuts && getButtonShortcutLabel(buttons, index)}
            />
        ))}
    </div>
);

const MorePanel = ({ heading, buttons, onPress, onClose, children }) => (
    <div
        className='fixed inset-x-0 bottom-0 z-320 flex flex-col border-t border-gold-line bg-panel/95 pb-(--safe-bottom)'
        style={{ maxHeight: 'calc(100% - var(--board-divider-bottom, 30%))' }}
    >
        <div className='grid grid-cols-[--spacing(8)_1fr_--spacing(8)] items-center gap-1 px-1 pt-1'>
            <span />
            <div className='min-w-0 text-center leading-snug'>{heading}</div>
            <Button isIconOnly size='sm' variant='ghost' title='Close' onPress={onClose}>
                <FontAwesomeIcon icon={faXmark} />
            </Button>
        </div>
        <div className='flex flex-col gap-1 overflow-auto p-2'>
            {children}
            {buttons.map((button, index) => (
                <Chip key={index} button={button} onPress={onPress} fullWidth />
            ))}
        </div>
    </div>
);

const Rule = () => (
    <div
        aria-hidden
        className='mx-auto mt-1 h-px w-[min(80%,--spacing(144))] shrink-0 bg-gold-hair'
    />
);

const lineRest = 1.6;
const lineSpeed = 18;

const OneLine = ({ lines, children }) => {
    const boxRef = useRef(null);
    const innerRef = useRef(null);
    const [over, setOver] = useState(0);
    useLayoutEffect(() => {
        const box = boxRef.current;
        const inner = innerRef.current;
        if (!lines || !box || !inner) {
            return;
        }
        // A few pixels over is a tall glyph or badge on a single line, not a second line to scroll to
        const measure = () => {
            const extra = inner.offsetHeight - box.clientHeight;
            const next = extra > box.clientHeight / 2 ? extra : 0;
            setOver((current) => (Math.abs(current - next) < 1 ? current : next));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        observer.observe(inner);
        return () => observer.disconnect();
    }, [lines]);
    // Only the setting, not motionOff()'s moments without motion (a page loading), which would leave it still
    const still = motionSettingOff();
    // A browser animation of transform runs off the main thread, unlike a script stepping it every frame
    useEffect(() => {
        const inner = innerRef.current;
        if (!lines || !inner || over <= 0 || still) {
            return;
        }
        const travel = Math.max(1, over / lineSpeed);
        const total = lineRest * 2 + travel * 2;
        const at = (seconds) => seconds / total;
        const easing = 'ease-in-out';
        const scroll = inner.animate(
            [
                { transform: 'translateY(0)', offset: 0, easing },
                { transform: 'translateY(0)', offset: at(lineRest), easing },
                { transform: `translateY(${-over}px)`, offset: at(lineRest + travel), easing },
                { transform: `translateY(${-over}px)`, offset: at(lineRest * 2 + travel), easing },
                { transform: 'translateY(0)', offset: 1 }
            ],
            { duration: total * 1000, iterations: Infinity }
        );
        return () => scroll.cancel();
    }, [lines, over, still]);
    if (!lines) {
        return <div>{children}</div>;
    }
    return (
        <div
            ref={boxRef}
            data-prompt-line=''
            data-scrolls={over > 0 ? '' : undefined}
            className={classNames(
                'leading-tight',
                still ? 'overflow-y-auto [scrollbar-width:none]' : 'overflow-hidden'
            )}
            style={{ maxHeight: '1.25em' }}
        >
            <div ref={innerRef}>{children}</div>
        </div>
    );
};

const titleFade = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: 0.25 }
};

const PhaseTrack = ({ phase, feed, beside }) => (
    <div className='flex items-center justify-center gap-2 px-2 pt-1'>
        {beside}
        <PhaseOrLog
            phase={phase}
            feed={feed}
            className='w-[min(100%,--spacing(144))] min-w-0 shrink'
        />
        {beside}
    </div>
);

const PromptBar = ({
    className,
    mode,
    phase,
    promptTitle,
    promptText: serverPromptText,
    buttons: allButtons,
    controls,
    selecting,
    onButtonClick,
    stackOptions = false,
    showLog = true,
    shortcuts = false,
    spectating = false
}) => {
    const promptButtons = useMemo(() => allButtons || [], [allButtons]);
    const {
        cards,
        pausedPromptId,
        responseDelay,
        promptText,
        endsTurn,
        endTurnReady,
        shortcutsEnabled,
        handleButtonClick,
        handleLookupValueSelected
    } = usePromptActions({
        buttons: promptButtons,
        controls,
        promptText: serverPromptText,
        onButtonClick
    });
    const buttons = useMemo(
        () =>
            endTurnReady
                ? promptButtons
                : promptButtons.map((button) =>
                      button.endsTurn ? { ...button, disabled: true } : button
                  ),
        [promptButtons, endTurnReady]
    );
    const selection = useSelection(selecting);
    const panelControls = (controls || []).filter((control) => !isInlineControl(control));
    const needsInput = panelControls.some((control) => inputControls.includes(control.type));
    const dock = mode === 'dock';
    const inputsInBar = dock && needsInput;
    const detailControls = inputsInBar
        ? panelControls.filter((control) => !inputControls.includes(control.type))
        : panelControls;
    const [moreOpen, setMoreOpen] = useState(false);
    const promptKey = `${serverPromptText}|${buttons.map((button) => button.promptId).join(',')}`;

    useEffect(() => {
        setMoreOpen(false);
    }, [promptKey]);
    const barRef = useRef(null);
    const [retracted, setRetracted] = useState(false);
    useEffect(() => {
        setRetracted(false);
    }, [promptKey]);

    const [room, setRoom] = useState(null);
    const chipsClipRef = useRef(null);
    const chipsLayerRef = useRef(null);
    const hintRef = useRef(null);
    const [spill, setSpill] = useState({ over: false, full: null, hint: null });
    // Measured after every render, so only a real change may set state, or it loops
    const roomNow = useRef(null);
    const spillNow = useRef(spill);
    const measureRef = useRef(null);
    measureRef.current = () => {
        const bar = barRef.current;
        const clip = chipsClipRef.current;
        if (!dock || !bar) {
            return;
        }
        const close = (a, b) => a !== null && b !== null && Math.abs(a - b) < 0.5;
        const keepRoom = (next) => {
            if (roomNow.current === null || Math.abs(roomNow.current - next) >= 1) {
                roomNow.current = next;
                setRoom(next);
            }
        };
        const keepSpill = (next) => {
            const current = spillNow.current;
            const same =
                current.over === next.over &&
                (next.full === null
                    ? current.full === null
                    : close(current.full, next.full) && close(current.hint, next.hint));
            if (!same) {
                spillNow.current = next;
                setSpill(next);
            }
        };
        const measure = () => {
            const zoom = parseFloat(getComputedStyle(bar).zoom) || 1;
            const height = bar.getBoundingClientRect().height;
            const layer = chipsLayerRef.current;
            const chips = layer?.querySelector('[data-prompt-chips]');
            const first = chips?.firstElementChild;
            if (!clip || !layer || !chips || !first) {
                keepRoom(Math.round(height));
                if (spillNow.current.over) {
                    keepSpill({ over: false, full: null, hint: null });
                }
                return;
            }
            const over =
                chips.getBoundingClientRect().bottom - first.getBoundingClientRect().bottom > 1;
            const fullPx = layer.getBoundingClientRect().height;
            const hintPx = hintRef.current?.getBoundingClientRect().height ?? 0;
            const around = height - clip.getBoundingClientRect().height;
            const next = Math.round(around + (over ? hintPx : fullPx));
            keepRoom(next);
            keepSpill({ over, full: fullPx / zoom, hint: hintPx / zoom });
        };
        measure();
    };
    useLayoutEffect(() => measureRef.current());
    useLayoutEffect(() => {
        if (!dock || !barRef.current) {
            return;
        }
        const observer = new ResizeObserver(() => measureRef.current());
        observer.observe(barRef.current);
        if (chipsLayerRef.current) {
            observer.observe(chipsLayerRef.current);
        }
        return () => observer.disconnect();
    }, [dock]);
    const drawnBack = dock && spill.over && retracted;
    const toggleSpill = (event) => {
        if (
            !dock ||
            !spill.over ||
            event.target.closest(
                'button, a, input, select, textarea, [role="button"], [role="menuitem"]'
            )
        ) {
            return;
        }
        setRetracted((current) => !current);
    };
    const spillMotion = { duration: motionOff() ? 0 : 0.25, ease: 'easeInOut' };
    const chevrons = dock && spill.over && (
        <FontAwesomeIcon
            icon={faChevronUp}
            aria-hidden
            data-prompt-spill={retracted ? 'back' : 'out'}
            className={classNames(
                'shrink-0 text-[--spacing(2.75)] text-ink-faint transition-transform duration-300 ease-in-out',
                { 'rotate-180': !retracted }
            )}
        />
    );
    const waiting = buttons.length === 0 && panelControls.length === 0 && !selection;
    const messages = useSelector((state) => state.lobby.currentGame?.messages);
    const feed = useLogFeed(messages, { enabled: showLog });
    const press = (event, button) => {
        setMoreOpen(false);
        handleButtonClick(event, button);
    };

    const waitingForServer = useWaitingForServer();
    const title = promptTitle && !waiting && (
        <div
            className={classNames(
                'text-sm leading-tight',
                endsTurn ? 'font-semibold text-gold' : 'font-normal text-ink-dim'
            )}
        >
            {promptTitle}
        </div>
    );
    const text = (
        <div
            className={classNames(
                'min-w-0 text-center leading-snug',
                dock && 'flex h-8 flex-col justify-center overflow-hidden',
                {
                    'text-sm font-medium text-ink': !waiting,
                    'text-xs italic text-ink-dim': waiting
                }
            )}
        >
            {dock ? (
                <AnimatePresence mode='wait' initial={false}>
                    {waitingForServer ? (
                        <motion.div key='waiting' {...titleFade}>
                            <WaitingChip />
                        </motion.div>
                    ) : (
                        title && (
                            <motion.div key='title' {...titleFade}>
                                {title}
                            </motion.div>
                        )
                    )}
                </AnimatePresence>
            ) : (
                title
            )}
            <OneLine lines={dock}>
                {promptText}
                {selection && selection.selected > 0 && (
                    <>
                        {' '}
                        <span className='ml-1 inline-block whitespace-nowrap rounded-full border border-gold-line px-1.5 text-xs text-gold'>
                            <span className='inline-block min-w-[0.68em] text-center'>
                                {selection.selected}
                            </span>{' '}
                            selected
                        </span>
                    </>
                )}
            </OneLine>
        </div>
    );
    const hasChips = buttons.length > 0 || panelControls.length > 0;
    const inlineControls = !dock && panelControls.length > 0;
    const chips = hasChips && (
        <div
            className={classNames('mt-1 flex min-w-0 flex-1 justify-center gap-1', {
                'max-h-[40dvh] overflow-y-auto': dock && !inputsInBar,
                'flex-col': inputsInBar && stackOptions
            })}
        >
            {inputsInBar && (
                <div data-prompt-controls='' className='flex min-w-0'>
                    <PromptControls
                        controls={panelControls}
                        only={(control) => inputControls.includes(control.type)}
                        cards={cards}
                        pausedPromptId={pausedPromptId}
                        onLookupValueSelected={handleLookupValueSelected}
                        compact
                    />
                </div>
            )}
            {buttons.length > 0 && (
                <ChipRows
                    buttons={buttons}
                    stacked={stackOptions}
                    shortcuts={shortcuts && shortcutsEnabled}
                    fill={!inputsInBar || stackOptions}
                    onPress={press}
                />
            )}
            {detailControls.length > 0 && !moreOpen && !inlineControls && (
                <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    className={classNames(chipClass(false), 'h-7 shrink-0')}
                    onPress={() => setMoreOpen(true)}
                >
                    Details
                </Button>
            )}
        </div>
    );

    const controlsInline = inlineControls && (
        <div data-prompt-controls='' className='flex flex-col'>
            <PromptControls
                controls={panelControls}
                cards={cards}
                pausedPromptId={pausedPromptId}
                onLookupValueSelected={handleLookupValueSelected}
            />
        </div>
    );

    const body = (
        <>
            <PhaseTrack phase={phase} feed={feed} beside={chevrons} />
            <Rule />
            <div className='flex flex-col px-2 pb-1 pt-1'>
                {!dock && <WaitingRow waiting={waitingForServer} />}
                {text}
                {dock ? (
                    <motion.div
                        ref={chipsClipRef}
                        data-prompt-clip=''
                        className='relative overflow-hidden'
                        initial={false}
                        animate={{
                            height:
                                spill.over && spill.full !== null
                                    ? drawnBack
                                        ? spill.hint
                                        : spill.full
                                    : 'auto'
                        }}
                        transition={spillMotion}
                    >
                        <motion.div
                            ref={chipsLayerRef}
                            className={classNames('flow-root', {
                                'pointer-events-none': drawnBack
                            })}
                            aria-hidden={drawnBack}
                            initial={false}
                            animate={{ opacity: drawnBack ? 0 : 1 }}
                            transition={spillMotion}
                        >
                            {chips || (!spectating && <div aria-hidden className='h-8' />)}
                        </motion.div>
                        <motion.div
                            ref={hintRef}
                            data-prompt-hint=''
                            aria-hidden={!drawnBack}
                            className='pointer-events-none absolute inset-x-0 top-0 flex h-8 items-center justify-center gap-1.5 pt-1 text-xs text-gold'
                            initial={false}
                            animate={{ opacity: drawnBack ? 1 : 0 }}
                            transition={spillMotion}
                        >
                            <FontAwesomeIcon icon={faHandPointer} className='animate-pulse' />
                            {`Tap to see the ${buttons.length} options`}
                        </motion.div>
                    </motion.div>
                ) : (
                    <>
                        {controlsInline}
                        {chips}
                    </>
                )}
            </div>
        </>
    );
    const bar = (
        <div
            ref={barRef}
            data-prompt-bar=''
            className={classNames(
                'hud-zoom relative w-full border-y border-gold-line',
                dock && spill.over ? 'cursor-pointer bg-panel/95' : 'bg-panel/90',
                { 'pb-(--safe-bottom)': dock },
                className
            )}
            onClick={toggleSpill}
        >
            {body}
            {responseDelay && (
                <div className='absolute inset-x-0 bottom-0'>
                    <PromptControls
                        controls={controls}
                        only={isInlineControl}
                        cards={cards}
                        pausedPromptId={pausedPromptId}
                        onLookupValueSelected={handleLookupValueSelected}
                        slimDelay
                    />
                </div>
            )}
            {moreOpen && dock && (
                <MorePanel
                    heading={
                        <>
                            {title}
                            <div className='text-sm font-semibold'>{promptText}</div>
                        </>
                    }
                    buttons={buttons}
                    onPress={press}
                    onClose={() => setMoreOpen(false)}
                >
                    <PromptControls
                        controls={detailControls}
                        cards={cards}
                        pausedPromptId={pausedPromptId}
                        onLookupValueSelected={(...args) => {
                            setMoreOpen(false);
                            handleLookupValueSelected(...args);
                        }}
                    />
                </MorePanel>
            )}
        </div>
    );
    if (!dock) {
        return bar;
    }
    return (
        <div
            data-prompt-dock=''
            className={classNames(
                'relative shrink-0',
                moreOpen || (spill.over && !drawnBack) ? 'z-320' : 'z-260'
            )}
            style={room === null ? undefined : { height: room }}
        >
            <div className={room === null ? 'relative' : 'absolute inset-x-0 bottom-0'}>{bar}</div>
        </div>
    );
};

export default PromptBar;
