import React from 'react';
import { useSelector } from 'react-redux';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPause, faPlay, faStop, faXmark } from '@fortawesome/free-solid-svg-icons';
import { clockAt } from '../../../shared/clock';
import ClockDigits from './ClockDigits';
import { formatTime, isReadable, secondsLeft } from './clockTime';
import useNow, { tickMs } from './useNow';

const lowTime = 60;
// Centres the font's digits, which sit slightly high. A whole pixel, as browsers round less away.
const textDrop = 'relative top-px';

const states = {
    out: {
        icon: faXmark,
        title: 'out of time',
        look: 'border-danger bg-panel/90',
        color: 'text-danger'
    },
    paused: {
        icon: faPause,
        title: 'paused',
        look: 'border-dashed border-edge bg-panel/90',
        color: 'text-ink-dim'
    },
    pausedTurn: {
        icon: faPause,
        title: 'paused on their turn',
        look: 'border-dashed border-gold bg-panel/90',
        color: 'text-gold'
    },
    waiting: {
        icon: faStop,
        title: 'not running',
        look: 'border-edge bg-panel/90',
        color: 'text-ink-dim'
    },
    delay: {
        title: 'delay before it runs',
        look: 'border-accent bg-accent',
        color: 'text-accent-foreground'
    },
    running: {
        icon: faPlay,
        title: 'running',
        look: 'border-accent bg-accent',
        color: 'text-accent-foreground'
    }
};

const stateOf = ({ active, paused }, { timeLeft, delayLeft }) => {
    if (timeLeft === 0) {
        return 'out';
    }
    if (paused) {
        return active ? 'pausedTurn' : 'paused';
    }
    if (!active) {
        return 'waiting';
    }
    return delayLeft > 0 ? 'delay' : 'running';
};

// A player's chess clock, filled on their turn: the time, then its state's icon or the delay left, over a line that
// drains with the delay. Every part keeps its width, so nothing moves as it counts.
const ChessClock = ({ player, compact = false, className }) => {
    const minutes = useSelector((state) => state.lobby.currentGame?.chessClockTimeLimit);
    const fullDelay = useSelector((state) => state.lobby.currentGame?.chessClockDelay) || 0;
    const clock = player?.chessClock;
    const now = useNow(isReadable(clock) && clock.startedAt !== null);
    if (!isReadable(clock)) {
        return null;
    }
    const left = clockAt(clock, now);
    const state = stateOf(clock, left);
    const { icon, title, look, color } = states[state];
    const seconds = secondsLeft(left.timeLeft);
    const low = seconds < lowTime;
    const running = ['delay', 'running'].includes(state);
    return (
        <div
            data-chess-clock={player.user?.username}
            data-clock-state={state}
            title={`Chess clock: ${title}`}
            className={classNames(
                'relative flex shrink-0 items-center overflow-hidden whitespace-nowrap rounded border font-semibold leading-none',
                compact
                    ? 'h-6 gap-0.5 pl-0.5 pr-0.75 text-sm'
                    : 'h-7.5 gap-1 pl-1.5 pr-1.75 text-xl',
                low && running
                    ? 'border-danger bg-danger text-danger-foreground'
                    : [look, low ? 'text-danger' : color],
                className
            )}
        >
            <span
                className={classNames(textDrop, 'flex', {
                    'animate-pulse motion-reduce:animate-none': low && state === 'running'
                })}
            >
                <ClockDigits time={formatTime(seconds, minutes >= 60)} />
            </span>
            <span
                className='flex shrink-0 items-center justify-end text-[0.8em]'
                style={{ width: `${0.7 * (String(fullDelay).length + 1)}em` }}
            >
                {icon ? (
                    <FontAwesomeIcon icon={icon} className='text-[0.9em]' />
                ) : (
                    <span className={textDrop}>{`+${secondsLeft(left.delayLeft)}`}</span>
                )}
            </span>
            {clock.active && left.delayLeft > 0 && fullDelay > 0 && (
                <span
                    aria-hidden
                    data-clock-delay=''
                    className='absolute inset-x-0 bottom-0 h-0.5 origin-left bg-current transition-transform ease-linear motion-reduce:transition-none'
                    style={{
                        transform: `scaleX(${Math.min(1, left.delayLeft / (fullDelay * 1000))})`,
                        transitionDuration: `${tickMs}ms`
                    }}
                />
            )}
        </div>
    );
};

export default ChessClock;
