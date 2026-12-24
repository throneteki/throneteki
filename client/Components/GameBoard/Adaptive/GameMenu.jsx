import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import classNames from 'classnames';
import { Description, Dropdown, Label, Popover, Separator } from '@heroui/react';
import Button from '../../Site/Button';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBars,
    faBug,
    faChevronRight,
    faCogs,
    faEye,
    faEyeSlash,
    faFlag,
    faKeyboard,
    faRightFromBracket,
    faTrophy,
    faUsers,
    faVideo,
    faWrench
} from '@fortawesome/free-solid-svg-icons';
import { toolButtonClass } from './toolButton';
import ConfirmDialog from '../../Site/ConfirmDialog';
import { connectionIconOf, pingLevelOf, pingTextOf } from '../../Navigation/ServerStatus';
import { SpectatorList, SpectatorSheet, spectatorPreview } from './SpectatorList';
import ReportProblemModal from '../ReportProblemModal';
import ReportDialog from '../../Reports/ReportDialog';
import { faFlag as faFlagOutline } from '@fortawesome/free-regular-svg-icons';
import {
    sendCancelProblemReportMessage,
    sendConcedeMessage,
    sendDescribeProblemMessage,
    mustConfirmLeave,
    sendLeaveGameMessage,
    sendReportProblemMessage,
    sendToggleManualModeMessage,
    sendToggleMuteSpectatorsMessage
} from '../../../redux/reducers/game';
import {
    boardNavbarStore,
    hidesNavbar,
    navbarMenuOpen,
    useAdaptiveLayoutMode,
    useBoardNavbar
} from '../../../boardLayoutStore';
import { useHud } from '../../../hudStore';
import { overlaySettingsOf } from '../../../hud';
import { replayEndOverlay } from './BoardOverlays';

const pingTones = { success: 'text-success', warning: 'text-warning', danger: 'text-danger' };

const icon = (glyph) => <FontAwesomeIcon icon={glyph} className='w-4' />;
const MenuText = ({ label, description, labelTone }) => (
    <span className='flex min-w-0 flex-col'>
        <Label className={labelTone}>{label}</Label>
        {description && <Description>{description}</Description>}
    </span>
);
const menuButtonWidth = 40;
const groupGapWidth = 9;
const GroupGap = () => (
    <span aria-hidden className='mx-1 my-2 w-px shrink-0 self-stretch bg-edge' />
);

const priority = [
    'settings',
    'result',
    'leave',
    'manual',
    'concede',
    'report',
    'spectators',
    'mute',
    'shortcuts'
];

const GameMenu = ({
    isPlaying,
    onSettingsClick,
    onShortcutsClick,
    room = 0,
    view,
    pinned = [],
    before
}) => {
    const dispatch = useDispatch();
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const user = useSelector((state) => state.auth.user);
    const [confirmingLeave, setConfirmingLeave] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [watching, setWatching] = useState(false);
    const [reportTarget, setReportTarget] = useState();
    const belowNavbar = hidesNavbar(useAdaptiveLayoutMode());
    const [navbarBounds, setNavbarBounds] = useState(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const overlaysShown = overlaySettingsOf(useHud()).enabled;
    const canReplay = !!currentGame?.gameOver && overlaysShown;
    const navMenu = navbarMenuOpen(useBoardNavbar());
    useEffect(() => {
        boardNavbarStore.set('gameMenu', menuOpen);
    }, [menuOpen]);
    useEffect(() => () => boardNavbarStore.set('gameMenu', false), []);
    useEffect(() => {
        if (navMenu) {
            setMenuOpen(false);
        }
    }, [navMenu]);
    const manualMode = !!currentGame?.manualMode;
    const muted = !!currentGame?.muteSpectators;
    const server = useSelector((state) => state.game);
    const spectators = currentGame?.spectators ?? [];
    const [spectatorsSeen, setSpectatorsSeen] = useState(spectators.length);
    const newSpectators = isPlaying && spectators.length !== spectatorsSeen;
    const [hasKeyboard] = useState(
        () => window.matchMedia?.('(any-pointer: fine)').matches ?? true
    );

    const leave = () => {
        if (mustConfirmLeave(currentGame, user)) {
            setConfirmingLeave(true);
            return;
        }
        dispatch(sendLeaveGameMessage());
    };

    const spectatorNames = spectatorPreview(spectators);
    const reportUser = (username) => setReportTarget({ source: 'user', username, inGame: true });
    const opponent = Object.values(currentGame?.players ?? {}).find(
        (player) => player.name !== user?.username
    )?.name;

    const items = [
        canReplay && {
            key: 'result',
            group: 'result',
            label: 'View result',
            glyph: faTrophy,
            description: 'Who won, as shown at the end',
            tone: 'text-warning',
            run: replayEndOverlay,
            named: true
        },
        {
            key: 'spectators',
            group: 'watch',
            label: `Spectators: ${spectators.length}`,
            glyph: faUsers,
            description: spectatorNames,
            tone: newSpectators ? 'text-warning' : undefined,
            run: () => setSpectatorsSeen(spectators.length),
            barOnly: true
        },
        isPlaying && {
            key: 'mute',
            group: 'watch',
            label: muted ? 'Un-mute spectators' : 'Mute spectators',
            glyph: muted ? faEyeSlash : faEye,
            description: muted ? 'Spectators cannot chat' : 'Spectators can chat',
            run: () => dispatch(sendToggleMuteSpectatorsMessage())
        },
        view && {
            key: 'view',
            group: 'tools',
            label: view.paused ? 'Free' : 'Auto',
            glyph: faVideo,
            tone: view.paused ? 'bg-gold/25 text-gold' : undefined,
            labelTone: view.paused ? 'text-gold' : undefined,
            description: view.paused ? 'Moving freely: tap to follow' : 'Following the action',
            run: view.paused ? view.resume : view.stop
        },
        { key: 'settings', group: 'tools', label: 'Settings', glyph: faCogs, run: onSettingsClick },
        hasKeyboard && {
            key: 'shortcuts',
            group: 'tools',
            label: 'Keyboard shortcuts',
            glyph: faKeyboard,
            run: onShortcutsClick
        },
        isPlaying && {
            key: 'manual',
            group: 'tools',
            label: manualMode ? 'Turn manual mode off' : 'Manual mode',
            glyph: faWrench,
            danger: manualMode,
            description: manualMode
                ? 'On: the rules are not fully enforced'
                : 'Off: ask your opponent to turn it on',
            run: () => dispatch(sendToggleManualModeMessage())
        },
        isPlaying && {
            key: 'report',
            group: 'tools',
            label: 'Report a problem',
            glyph: faBug,
            run: () => {
                dispatch(sendReportProblemMessage());
                setReporting(true);
            }
        },
        isPlaying &&
            opponent && {
                key: 'report-player',
                group: 'tools',
                label: `Report ${opponent}`,
                glyph: faFlagOutline,
                description: 'Tell the moderators about their behaviour',
                run: () => reportUser(opponent),
                menuOnly: true
            },
        isPlaying && {
            key: 'concede',
            group: 'out',
            label: 'Concede',
            glyph: faFlag,
            run: () => dispatch(sendConcedeMessage()),
            leaving: true,
            named: true
        },
        {
            key: 'leave',
            group: 'out',
            label: 'Leave game',
            short: 'Leave',
            glyph: faRightFromBracket,
            run: leave,
            danger: true,
            leaving: true,
            named: true
        }
    ].filter(Boolean);

    const status = [
        {
            key: 'server',
            label: `Game server: ${pingTextOf(server)}`,
            glyph: connectionIconOf(server),
            tone: pingTones[pingLevelOf(server)]
        },
        {
            key: 'spectators-status',
            label: `Spectators: ${spectators.length}`,
            glyph: faUsers,
            description: spectatorNames,
            tone: newSpectators ? 'text-warning' : undefined,
            opens: true
        }
    ];

    const measureRef = useRef(null);
    const [widths, setWidths] = useState({});
    const itemsKey = items.map((item) => item.key + item.label).join('|');
    const measuring = room > 0;
    useLayoutEffect(() => {
        const row = measureRef.current;
        if (!row) {
            return;
        }
        const measure = () =>
            setWidths((current) => {
                const next = Object.fromEntries(
                    [...row.children].map((child) => [child.dataset.key, child.offsetWidth])
                );
                const keys = Object.keys(next);
                const same =
                    keys.length === Object.keys(current).length &&
                    keys.every((key) => next[key] === current[key]);
                return same ? current : next;
            });
        measure();
        // The labels widen once the web font loads, which may be after the first measure
        const observer = new ResizeObserver(measure);
        [...row.children].forEach((child) => observer.observe(child));
        return () => observer.disconnect();
    }, [itemsKey, measuring]);
    const widthOf = (item) => widths[item.key] ?? Infinity;
    const barCandidates = items.filter((item) => !item.menuOnly);
    const pinnedItems = barCandidates.filter((item) => pinned.includes(item.key));
    let inBar = new Set(pinnedItems.map((item) => item.key));
    if (measuring) {
        const groups = new Set(barCandidates.map((item) => item.group)).size;
        const total = barCandidates.reduce(
            (sum, item) => sum + widthOf(item),
            (groups - 1) * groupGapWidth
        );
        if (total <= room) {
            inBar = new Set(barCandidates.map((item) => item.key));
        } else {
            let used = pinnedItems.reduce(
                (sum, item) => sum + widthOf(item),
                menuButtonWidth + groups * groupGapWidth
            );
            for (const key of priority) {
                const item = items.find((entry) => entry.key === key);
                if (item && !inBar.has(key) && used + widthOf(item) <= room) {
                    used += widthOf(item);
                    inBar.add(key);
                }
            }
        }
    }
    const bar = items.filter((item) => inBar.has(item.key));
    const inMenu = items.filter((item) => !inBar.has(item.key) && !item.barOnly);
    const tools = inMenu.filter((item) => !item.leaving);
    const ways = inMenu.filter((item) => item.leaving);
    const showMenu = !measuring || inMenu.length > 0;
    const run = (key) => items.find((item) => item.key === key)?.run?.();

    const barButton = (item, measure = false) => {
        const button = (
            <Button
                key={item.key}
                data-key={item.key}
                size='sm'
                variant='ghost'
                title={item.description ? `${item.label}: ${item.description}` : item.label}
                aria-label={item.label}
                className={classNames(
                    'relative h-full shrink-0 overflow-visible rounded-none',
                    item.named ? 'min-w-0 gap-1.5 px-2.5 text-sm' : 'min-w-9 gap-1 px-2',
                    item.tone,
                    { 'text-danger': item.danger }
                )}
                onPress={item.key === 'spectators' ? undefined : item.run}
            >
                {item.named ? (
                    <>
                        <FontAwesomeIcon icon={item.glyph} className='text-base' />
                        {item.short ?? item.label}
                    </>
                ) : (
                    <FontAwesomeIcon icon={item.glyph} className='text-base' />
                )}
                {item.key === 'spectators' && (
                    <span className='text-xs font-semibold tabular-nums'>{spectators.length}</span>
                )}
                {item.key === 'spectators' && newSpectators && (
                    <span
                        data-spectators-changed=''
                        className='absolute right-0.5 top-1 h-2 w-2 rounded-full bg-warning'
                    />
                )}
            </Button>
        );
        if (measure || item.key !== 'spectators') {
            return button;
        }
        return (
            <Popover key={item.key} onOpenChange={(open) => open && item.run()}>
                {button}
                <Popover.Content
                    placement='top'
                    offset={6}
                    className='border border-gold-line bg-panel/95'
                >
                    {/* Zoomed inside, as the popover is placed in screen pixels */}
                    <Popover.Dialog aria-label='Spectators' className='hud-zoom p-6'>
                        <SpectatorList spectators={spectators} onReport={reportUser} />
                    </Popover.Dialog>
                </Popover.Content>
            </Popover>
        );
    };
    const barGroups = (list) =>
        list.reduce((groups, item) => {
            const last = groups[groups.length - 1];
            if (last && last.group === item.group) {
                last.items.push(item);
            } else {
                groups.push({ group: item.group, items: [item] });
            }
            return groups;
        }, []);
    const menuItem = (item) => (
        <Dropdown.Item
            key={item.key}
            id={item.key}
            textValue={item.label}
            variant={item.danger ? 'danger' : undefined}
            className={classNames('gap-2', item.danger ? 'text-danger' : item.tone)}
        >
            {icon(item.glyph)}
            <MenuText
                label={item.label}
                description={item.description}
                labelTone={item.labelTone}
            />
        </Dropdown.Item>
    );

    return (
        <div className='relative flex h-full items-stretch'>
            {measuring && (
                <div
                    ref={measureRef}
                    aria-hidden
                    className='pointer-events-none invisible absolute right-0 top-0 flex h-full'
                >
                    {barCandidates.map((item) => barButton(item, true))}
                </div>
            )}
            {barGroups(bar).map(({ group, items: grouped }, index) => (
                <React.Fragment key={group}>
                    {index > 0 && <GroupGap />}
                    {grouped.map((item) => barButton(item))}
                </React.Fragment>
            ))}
            {bar.length > 0 && (before || showMenu) && <GroupGap />}
            {before}
            {showMenu && (
                <Dropdown
                    isOpen={menuOpen}
                    onOpenChange={(open) => {
                        setMenuOpen(open);
                        if (open) {
                            setSpectatorsSeen(spectators.length);
                        }
                    }}
                >
                    <Button
                        isIconOnly
                        size='sm'
                        variant='ghost'
                        className={classNames(toolButtonClass, 'relative overflow-visible')}
                        title={
                            newSpectators ? 'Game menu: the spectators have changed' : 'Game menu'
                        }
                    >
                        <FontAwesomeIcon icon={faBars} className='text-base' />
                        {manualMode && isPlaying && !inBar.has('manual') && (
                            <FontAwesomeIcon
                                icon={faWrench}
                                title='Manual mode is on'
                                className='absolute left-0.5 top-0.5 text-[--spacing(2.4)] text-danger'
                            />
                        )}
                        {newSpectators && !inBar.has('spectators') && (
                            <span
                                data-spectators-changed=''
                                className='absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-warning'
                            />
                        )}
                    </Button>
                    <Dropdown.Popover
                        placement='top end'
                        className='min-w-56'
                        boundaryElement={(belowNavbar && navbarBounds) || undefined}
                    >
                        <Dropdown.Menu
                            aria-label='Game menu'
                            onAction={(key) =>
                                key === 'spectators-status'
                                    ? setWatching(true)
                                    : status.some((item) => item.key === key)
                                      ? undefined
                                      : run(key)
                            }
                        >
                            <Dropdown.Section>
                                {status.map((item) => (
                                    <Dropdown.Item
                                        key={item.key}
                                        id={item.key}
                                        textValue={item.label}
                                        className={classNames(
                                            'gap-2',
                                            { 'cursor-default': !item.opens },
                                            item.tone
                                        )}
                                    >
                                        <FontAwesomeIcon
                                            icon={item.glyph}
                                            className={classNames('w-4', item.tone)}
                                        />
                                        <MenuText
                                            label={item.label}
                                            description={item.description}
                                        />
                                        {item.opens && (
                                            <FontAwesomeIcon
                                                icon={faChevronRight}
                                                className='ml-auto text-xs text-ink-faint'
                                            />
                                        )}
                                    </Dropdown.Item>
                                ))}
                            </Dropdown.Section>
                            {tools.length > 0 && <Separator />}
                            {tools.length > 0 && (
                                <Dropdown.Section>{tools.map(menuItem)}</Dropdown.Section>
                            )}
                            {ways.length > 0 && <Separator />}
                            {ways.length > 0 && (
                                <Dropdown.Section>{ways.map(menuItem)}</Dropdown.Section>
                            )}
                        </Dropdown.Menu>
                    </Dropdown.Popover>
                </Dropdown>
            )}
            {belowNavbar &&
                createPortal(
                    <div
                        ref={setNavbarBounds}
                        aria-hidden
                        className='pointer-events-none invisible fixed inset-x-0 bottom-0 top-[calc(3rem+var(--safe-top))]'
                    />,
                    document.body
                )}
            <SpectatorSheet
                isOpen={watching}
                onOpenChange={setWatching}
                spectators={spectators}
                muted={muted}
                onReport={reportUser}
                onToggleMute={
                    isPlaying ? () => dispatch(sendToggleMuteSpectatorsMessage()) : undefined
                }
            />
            <ConfirmDialog
                isOpen={confirmingLeave}
                message='Your game is not finished, and you will automatically concede when leaving. Are you sure you want to leave?'
                onOpenChange={setConfirmingLeave}
                onCancel={() => setConfirmingLeave(false)}
                onOk={async () => {
                    dispatch(sendLeaveGameMessage());
                }}
            />
            {isPlaying && (
                <ReportProblemModal
                    isOpen={reporting}
                    onCancel={() => {
                        dispatch(sendCancelProblemReportMessage());
                        setReporting(false);
                    }}
                    onSend={(description) => {
                        dispatch(sendDescribeProblemMessage(description));
                        setReporting(false);
                    }}
                />
            )}
            {reportTarget && (
                <ReportDialog target={reportTarget} onClose={() => setReportTarget(undefined)} />
            )}
        </div>
    );
};

export default GameMenu;
