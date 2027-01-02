import React, { useLayoutEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import classNames from 'classnames';
import { Popover } from '@heroui/react';
import PlayerAvatar from './PlayerAvatar';
import ChessClock from '../ChessClock';
import StatContainer from '../StatContainer';
import StatDisplay from '../StatDisplay';
import { sendChangeStatMessage } from '../../../redux/reducers/game';

const stats = [
    { code: 'totalPower', change: 'power', name: 'Power' },
    { code: 'gold', change: 'gold', name: 'Gold' },
    { code: 'initiative', change: 'initiative', name: 'Initiative' },
    { code: 'claim', change: 'claim', name: 'Claim' },
    { code: 'reserve', change: 'reserve', name: 'Reserve' }
];

const StatChanger = ({ placement, display }) => (
    <Popover>
        <Popover.Trigger className='flex h-full items-center rounded-md data-[pressed=true]:bg-quiet'>
            {display(false, true)}
        </Popover.Trigger>
        <Popover.Content
            placement={placement}
            offset={6}
            className='border border-gold-line bg-panel/95'
        >
            {/* Zoomed inside, as the popover is placed in screen pixels */}
            <Popover.Dialog aria-label='Change stat' className='hud-zoom p-5'>
                <div className='flex h-8 items-center'>{display(true, false)}</div>
            </Popover.Dialog>
        </Popover.Content>
    </Popover>
);

const useRoomBeside = (barRef, statsRef, avatarRef, enabled) => {
    const [room, setRoom] = useState(0);
    const measure = () => {
        const bar = barRef.current;
        const stats = statsRef.current;
        if (!enabled || !bar || !stats) {
            return;
        }
        const style = getComputedStyle(bar);
        const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        // The stats' own width, not their box's, which stretches into whatever is spare
        const content = [...stats.children].reduce(
            (sum, child) => sum + child.offsetWidth,
            avatarRef.current?.offsetWidth ?? 0
        );
        const next = Math.max(0, bar.clientWidth - padding - content);
        setRoom((current) => (Math.abs(current - next) < 1 ? current : next));
    };
    const measureRef = useRef(measure);
    measureRef.current = measure;
    useLayoutEffect(measure);
    useLayoutEffect(() => {
        const bar = barRef.current;
        const stats = statsRef.current;
        if (!enabled || !bar || !stats) {
            return;
        }
        const observer = new ResizeObserver(() => measureRef.current());
        observer.observe(bar);
        [...stats.children].forEach((child) => observer.observe(child));
        return () => observer.disconnect();
    }, [enabled, barRef, statsRef]);
    return room;
};

const PlayerStatsBar = ({
    player,
    vertical = false,
    columns = 1,
    mirrored = false,
    compact = false,
    canChange = false,
    showSeat = false,
    edge,
    backdrop,
    className,
    children
}) => {
    const dispatch = useDispatch();
    const barRef = useRef(null);
    const statsRef = useRef(null);
    const avatarRef = useRef(null);
    const room = useRoomBeside(
        barRef,
        statsRef,
        avatarRef,
        !vertical && typeof children === 'function'
    );
    if (!player) {
        return null;
    }
    const username = player.user?.username;
    const statClass = 'border-none';
    const fill = vertical ? undefined : compact ? 'h-7.5 w-7.5' : 'h-8.5 w-8.5';
    const statHeight = vertical ? 'h-7' : compact ? 'h-7.5' : 'h-8.5';
    const end = typeof children === 'function' ? children(vertical ? 0 : room) : children;
    const grid = vertical && columns > 1;
    const seatBadge = (place) =>
        showSeat &&
        player.seatNo !== undefined && (
            <span
                title={`Seat ${player.seatNo}`}
                className={classNames(
                    'absolute z-10 rounded-full border border-edge bg-banner-idle px-1 text-[--spacing(2.5)] font-bold leading-tight text-ink',
                    place
                )}
            >
                {player.seatNo}
            </span>
        );
    const firstBadge = (place) =>
        player.firstPlayer && (
            <span
                className={classNames(
                    'absolute z-10 rounded-full bg-first-player px-1 pt-0.5 text-[--spacing(2.5)] font-bold leading-tight text-first-player-fg',
                    place
                )}
            >
                1st
            </span>
        );
    const [seatPlace, firstPlace] = vertical
        ? ['-left-1.5 -top-1', '-bottom-0.5 -right-1.5']
        : edge === 'bottom'
          ? ['-left-2 -top-1', '-right-2.5 -top-1']
          : ['-left-2 -bottom-1', '-right-2.5 -bottom-1'];
    const changerPlacement = vertical
        ? edge === 'right'
            ? 'left'
            : 'right'
        : edge === 'top'
          ? 'bottom'
          : 'top';
    const items = 1 + stats.length;
    const endSpan = columns - (items % columns) || columns;
    const lastRow = Math.ceil((items + (end ? endSpan : 0)) / columns) - 1;
    const placeOf = (index, span = 1) => {
        if (!grid) {
            return undefined;
        }
        const row = Math.floor(index / columns);
        return {
            gridRow: (mirrored ? lastRow - row : row) + 1,
            gridColumn: `${(index % columns) + 1} / span ${span}`
        };
    };
    const statDisplay = (stat, controls, small) => (
        <StatDisplay
            showControls={controls}
            statName={stat.name}
            statCode={stat.code}
            statValue={player.stats?.[stat.code] ?? 0}
            onMinusClick={() => dispatch(sendChangeStatMessage(stat.change, -1))}
            onPlusClick={() => dispatch(sendChangeStatMessage(stat.change, 1))}
            compact={small}
            size={vertical ? undefined : compact ? 7.5 : 8.5}
        />
    );

    return (
        <div
            ref={barRef}
            data-stats-bar={username}
            style={grid ? { gridTemplateColumns: `repeat(${columns}, auto)` } : undefined}
            className={classNames(
                'hud-zoom items-center',
                backdrop ? 'relative isolate' : 'bg-panel/90',
                grid
                    ? 'grid min-h-0 shrink justify-center justify-items-center gap-x-1.5 px-0.5'
                    : vertical
                      ? classNames(
                            'flex min-h-0 shrink px-0.5',
                            mirrored ? 'flex-col-reverse' : 'flex-col'
                        )
                      : classNames(
                            'relative z-245 box-content flex shrink-0 border-edge pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]',
                            compact
                                ? 'h-9 [--tool-size:--spacing(9)]'
                                : 'h-10 [--tool-size:--spacing(10)]',
                            {
                                'pt-(--safe-top)': edge === 'top',
                                'pb-(--safe-bottom)': edge === 'bottom'
                            }
                        ),
                className
            )}
        >
            {backdrop && (
                <div
                    aria-hidden
                    className={classNames(
                        'pointer-events-none absolute right-0 -z-10 border-edge shadow-[0_2px_8px_rgba(0,0,0,0.5)]',
                        grid && end
                            ? 'inset-y-0 left-0 rounded border'
                            : 'left-4 top-1/2 h-4.5 -translate-y-1/2 rounded-r-md border border-l-0',
                        backdrop
                    )}
                />
            )}
            <div
                ref={avatarRef}
                style={placeOf(0)}
                className={classNames(
                    'relative shrink-0',
                    vertical
                        ? 'px-1 py-1.5'
                        : classNames('flex h-full items-center', compact ? 'w-10.5' : 'w-11')
                )}
                title={player.firstPlayer ? `${username} (first player)` : username}
            >
                <span className='relative block'>
                    <PlayerAvatar
                        name={username}
                        className={classNames(
                            'shadow-[0_2px_6px_rgba(0,0,0,0.6)] after:absolute after:inset-0 after:rounded-[inherit]',
                            fill ?? 'h-6 w-6',
                            player.firstPlayer
                                ? 'after:border-2 after:border-first-player'
                                : 'after:border after:border-ink-faint'
                        )}
                    />
                    {seatBadge(seatPlace)}
                    {firstBadge(firstPlace)}
                </span>
            </div>
            <div
                ref={statsRef}
                data-stats-strip=''
                className={classNames(
                    grid
                        ? 'contents'
                        : vertical
                          ? classNames(
                                'flex min-h-0 w-full flex-1 items-center overflow-y-auto overflow-x-hidden [scrollbar-width:none] *:shrink-0',
                                mirrored ? 'flex-col-reverse' : 'flex-col'
                            )
                          : 'flex h-full min-w-0 flex-1 items-center overflow-x-auto overflow-y-hidden [scrollbar-width:none] *:shrink-0'
                )}
            >
                {!vertical && (
                    <span className='max-w-32 truncate pr-2 font-bold leading-normal max-md:hidden'>
                        {username || 'Noone'}
                    </span>
                )}
                {stats.map((stat, index) => (
                    <StatContainer
                        key={stat.code}
                        style={placeOf(index + 1)}
                        title={stat.name}
                        className={classNames(statClass, {
                            'initiative-stat relative': stat.code === 'initiative',
                            '-mx-0.5': compact && !vertical && player.chessClock
                        })}
                        height={statHeight}
                    >
                        {canChange && compact ? (
                            <StatChanger
                                placement={changerPlacement}
                                display={(controls, small) => statDisplay(stat, controls, small)}
                            />
                        ) : (
                            statDisplay(stat, canChange, compact)
                        )}
                    </StatContainer>
                ))}
                {!vertical && <ChessClock player={player} compact={compact} className='ml-1' />}
            </div>
            {end && (
                <div
                    style={placeOf(items, endSpan)}
                    className={classNames(
                        'flex shrink-0 items-center',
                        grid
                            ? 'justify-end justify-self-stretch pl-1'
                            : vertical
                              ? 'mt-auto flex-col'
                              : 'self-stretch'
                    )}
                >
                    {end}
                </div>
            )}
        </div>
    );
};

export default PlayerStatsBar;
