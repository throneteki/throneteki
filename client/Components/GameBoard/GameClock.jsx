import React from 'react';
import { useSelector } from 'react-redux';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faClock,
    faFlagCheckered,
    faHourglassEnd,
    faHourglassHalf,
    faHourglassStart,
    faPause
} from '@fortawesome/free-solid-svg-icons';
import { clockAt } from '../../../shared/clock';
import ClockDigits from './ClockDigits';
import { formatTime, isReadable, secondsLeft } from './clockTime';
import useNow from './useNow';

const lowTime = 5 * 60;

const limitState = ({ active, paused }, seconds) => {
    if (seconds === 0) {
        return { icon: faHourglassEnd, title: 'Time is up' };
    }
    if (paused) {
        return { icon: faPause, title: 'Game time left (paused)' };
    }
    return active
        ? { icon: faHourglassHalf, title: 'Game time left' }
        : { icon: faHourglassStart, title: 'Game time left (starts after setup)' };
};

// What is left of the game's time limit or, fainter, the time played. Hidden in a game with only chess clocks.
const GameClock = ({ compact = false, className }) => {
    const game = useSelector((state) => state.lobby.currentGame);
    const { startedAt, finishedAt, gameOver } = game ?? {};
    const limit = game?.useGameTimeLimit && isReadable(game.timeLimit) ? game.timeLimit : undefined;
    const shown = !!limit || (!!startedAt && !game.useChessClocks);
    const now = useNow(limit ? limit.startedAt !== null : shown && !finishedAt);

    if (!shown) {
        return null;
    }

    const played = (finishedAt ? new Date(finishedAt) : now) - new Date(startedAt);
    const seconds = limit
        ? secondsLeft(clockAt(limit, now).timeLeft)
        : Math.max(0, Math.floor(played / 1000));
    const ended = gameOver || !!finishedAt;
    const { icon, title } = limit
        ? limitState(limit, seconds)
        : { icon: faClock, title: 'Time played' };
    return (
        <span
            data-game-clock={limit ? 'limit' : 'played'}
            title={ended ? 'Game over' : title}
            className={classNames(
                'pointer-events-auto flex shrink-0 items-center whitespace-nowrap font-semibold leading-none',
                compact ? 'gap-0.5 px-1 text-lg' : 'gap-1.5 px-3 text-2xl',
                limit ? (seconds < lowTime ? 'text-danger' : 'text-ink') : 'text-ink-faint',
                className
            )}
        >
            <FontAwesomeIcon
                icon={ended ? faFlagCheckered : icon}
                fixedWidth
                className='text-[0.75em]'
            />
            <ClockDigits time={formatTime(seconds, !!limit && game.gameTimeLimit >= 60)} />
        </span>
    );
};

export default GameClock;
