import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import auth, { setUser } from '../redux/reducers/auth.js';
import lobby, { receiveGameState } from '../redux/reducers/lobby';
import game, {
    gameConnected,
    gameConnectionFailed,
    gameConnectionLost,
    gameReconnecting,
    gameRetryScheduled,
    reconnectGameNow,
    sendCardClickedMessage
} from '../redux/reducers/game.js';
import navigation from '../redux/reducers/navigation.js';
import admin from '../redux/reducers/admin';
import { apiSlice } from '../redux/middleware/api';
import { serverWait } from '../Components/GameBoard/serverWait';
import {
    applyPredictions,
    predictionFor,
    predictions,
    pressFor
} from '../Components/GameBoard/predictions';
import flipMiddleware from '../redux/middleware/flip.js';
import GameBoard from '../Components/GameBoard/GameBoard';
import { useDragMove } from '../Components/GameBoard/useDragMove';
import {
    addTimers,
    boardFixtures,
    fixtureActions,
    fixtureUsername,
    runTimers,
    spectatorName,
    suits,
    withLongText
} from './boardFixtures';

// A pretend game server's round trip (&lag=ms). The board shows what the real client predicts, and the pretend
// server does it after this long.
let devLag = 0;
let devTruth;
// A pretend dropped connection: retries fail, with a doubling delay, until it is regained or asked to reconnect
let devRetry;
const loseConnection = (dispatch) => {
    clearTimeout(devRetry);
    dispatch(gameConnectionLost('transport close'));
    let delay = 1000;
    const retry = () => {
        dispatch(gameRetryScheduled(Date.now() + delay));
        devRetry = setTimeout(attempt, delay);
        delay = Math.min(delay * 2, 10000);
    };
    const attempt = () => {
        dispatch(gameReconnecting());
        devRetry = setTimeout(() => {
            dispatch(gameConnectionFailed('xhr poll error'));
            retry();
        }, 1000);
    };
    retry();
};
const regainConnection = (dispatch) => {
    clearTimeout(devRetry);
    dispatch(gameConnected());
};
const lagMiddleware = (store) => (next) => (action) => {
    if (reconnectGameNow.match(action) && store.getState().game.lost) {
        clearTimeout(devRetry);
        store.dispatch(gameReconnecting());
        devRetry = setTimeout(() => store.dispatch(gameConnected()), 1200);
        return next(action);
    }
    if (receiveGameState.match(action)) {
        const { game, username } = action.payload;
        devTruth = game;
        return next(
            receiveGameState(applyPredictions(game, predictions.list(), username), username)
        );
    }
    if (action.type.startsWith('game/send')) {
        const user = store.getState().auth.user;
        const shown = store.getState().lobby.currentGame;
        const prediction = predictionFor(action, shown, user);
        const press = pressFor(action, shown, user);
        const quiet = sendCardClickedMessage.match(action) && !press;
        const seq = serverWait.sent(undefined, { quiet });
        predictions.add(seq, [prediction, press]);
        const shows = predictions.list().some((one) => one.seq === seq);
        if (shows) {
            store.dispatch(receiveGameState(devTruth, user?.username));
        }
        setTimeout(() => {
            serverWait.handled(seq);
            predictions.handled(seq);
            if (shows && devTruth) {
                if (prediction) {
                    devTruth = applyPredictions(devTruth, [prediction], user?.username, true);
                }
                store.dispatch(receiveGameState(devTruth, user?.username));
            }
        }, devLag);
    }
    return next(action);
};

// A store of its own, with no game server. flipMiddleware makes cards fly between zones, as in the real store.
const createFixtureStore = () =>
    configureStore({
        reducer: { admin, api: apiSlice.reducer, auth, navigation, lobby, game },
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware({ serializableCheck: false, immutableCheck: false })
                .concat(lagMiddleware)
                .concat(flipMiddleware)
                .concat(apiSlice.middleware)
    });

// Enough spectators to test their count and list
const crowdSize = 60;
const watcher = (name) => ({ id: name, name, user: { username: name } });
const buildFixture = ({ fixture, players, long, manual, spectate, crowd, limit, clocks }) => {
    const built = boardFixtures[fixture].build({ players });
    const state = { ...(long ? withLongText(built) : built), manualMode: manual };
    state.spectators = [
        ...(spectate ? [watcher(spectatorName)] : []),
        ...(crowd
            ? Array.from({ length: crowdSize }, (_, index) => watcher(`Spectator${index + 1}`))
            : [])
    ];
    addTimers(state, { limit, clocks });
    return state;
};

const viewerOf = (spectate) => (spectate ? spectatorName : fixtureUsername);

// The board expects a game before it first draws, as it has in a real game
const loadFixture = (store, state, spectate) => {
    store.dispatch(
        setUser({
            username: viewerOf(spectate),
            permissions: {},
            settings: {}
        })
    );
    store.dispatch(receiveGameState(state, viewerOf(spectate)));
    // With no server to ask, the card lookups (naming a card or a trait) search the scenario's own cards
    store.dispatch(apiSlice.util.upsertQueryData('getCards', undefined, cardsOf(state)));
};

const cardsOf = (state) => {
    const found = {};
    const visit = (value) => {
        if (Array.isArray(value)) {
            value.forEach(visit);
        } else if (value && typeof value === 'object') {
            if (value.code && value.name) {
                found[value.code] = {
                    code: value.code,
                    name: value.name,
                    traits: value.traits ?? []
                };
            }
            Object.values(value).forEach(visit);
        }
    };
    visit(state.players);
    return found;
};

const setQuery = (values) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(values)) {
        if (value === undefined || value === false) {
            url.searchParams.delete(key);
        } else {
            url.searchParams.set(key, value === true ? '1' : value);
        }
    }
    window.history.replaceState(window.history.state, '', url);
};

// The board remembers the overlays shown in each game, and every scenario is the same game
const forgetOverlays = () => {
    try {
        sessionStorage.removeItem('board-overlays:fixture');
    } catch {
        // Without it, an overlay already seen in this tab is not shown again
    }
};

const openKey = 'mock-controls-open';
const readOpen = () => {
    try {
        return localStorage.getItem(openKey) !== 'false';
    } catch {
        return true;
    }
};

// Remembers where it is and whether it is open. Outside the page, as the overlays are, so it can be used over one.
const ControlsPanel = ({ children }) => {
    const [open, setOpen] = useState(readOpen);
    const { panelRef, handleRef, keepInView } = useDragMove({
        storageKey: 'mock-controls-position',
        getDefaultPosition: (panel) => ({ x: 4, y: window.innerHeight - panel.offsetHeight - 4 })
    });

    useEffect(() => {
        const observer = new ResizeObserver(keepInView);
        observer.observe(panelRef.current);
        return () => observer.disconnect();
    }, [panelRef, keepInView]);

    const toggle = () => {
        setOpen(!open);
        try {
            localStorage.setItem(openKey, String(!open));
        } catch {
            // It is then open or not for this visit only
        }
    };

    return createPortal(
        <div
            ref={panelRef}
            data-mock-controls=''
            className='fixed left-0 top-0 z-500 flex max-h-dvh w-56 flex-col overflow-hidden rounded-lg border border-white/15 bg-black/90 text-xs text-white shadow-xl'
        >
            <div
                ref={handleRef}
                className='flex shrink-0 cursor-grab touch-none select-none items-center border-b border-white/15 p-2 font-semibold'
            >
                <span className='flex-1'>Mock controls</span>
                <button
                    type='button'
                    data-no-drag=''
                    className='rounded px-1.5 text-ink-faint hover:bg-white/10'
                    aria-label={open ? 'Hide the controls' : 'Show the controls'}
                    aria-expanded={open}
                    onClick={toggle}
                >
                    {open ? '▾' : '▸'}
                </button>
            </div>
            {open && (
                <div className='flex min-h-0 flex-col gap-2.5 overflow-y-auto p-2'>{children}</div>
            )}
        </div>,
        document.body
    );
};

const Section = ({ title, children }) => (
    <div className='flex flex-col gap-1'>
        <div className='text-[10px] font-semibold uppercase tracking-wider text-ink-faint'>
            {title}
        </div>
        {children}
    </div>
);

const Segmented = ({ label, value, options, onChange }) => (
    <div role='radiogroup' aria-label={label} className='flex rounded-md bg-white/10 p-0.5'>
        {options.map(([option, text]) => (
            <button
                key={option}
                type='button'
                role='radio'
                aria-checked={value === option}
                className={classNames(
                    'flex-1 rounded px-2 py-0.5',
                    value === option ? 'bg-amber-500 font-semibold text-black' : 'hover:bg-white/10'
                )}
                onClick={() => onChange(option)}
            >
                {text}
            </button>
        ))}
    </div>
);

const Toggle = ({ label, checked, onChange }) => (
    <label className='flex cursor-pointer items-center gap-1.5'>
        <input
            type='checkbox'
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
        />
        {label}
    </label>
);

// Also unchecked by the board's own "Reconnect now"
const ConnectionToggle = () => {
    const dispatch = useDispatch();
    const lost = useSelector((state) => !!state.game.lost);
    return (
        <Toggle
            label='Lose connection'
            checked={lost}
            onChange={(lose) => (lose ? loseConnection(dispatch) : regainConnection(dispatch))}
        />
    );
};

const selectClass = 'w-full min-w-0 rounded-md border border-white/15 bg-black px-1 py-1';
const buttonClass = 'rounded-md bg-white/10 px-2 py-1 text-left hover:bg-white/20';

const playerCounts = ['2', '3', '4', '5', '6'];
// Either side of how long the board waits before saying it is waiting (serverWait's waitingShownAfter)
const lags = [
    ['0', 'None'],
    ['300', '0.3s'],
    ['1000', '1s'],
    ['5000', '5s']
];
const toggles = [
    ['long', 'Long text'],
    ['manual', 'Manual'],
    ['spectate', 'Spectate'],
    ['crowd', 'Crowd']
];
// With neither, the board shows the time played
const timerToggles = [
    ['limit', 'Time limit'],
    ['clocks', 'Chess clocks']
];

const fixtureFor = (fixture, players) =>
    boardFixtures[fixture] && suits(boardFixtures[fixture], players) ? fixture : 'mid';

const queryValue = (name) => new URLSearchParams(window.location.search).get(name);
const readOptions = () => {
    const asked = queryValue('players');
    const players = playerCounts.includes(asked) ? asked : '2';
    return {
        players,
        fixture: fixtureFor(queryValue('fixture'), players),
        ...Object.fromEntries(
            [...toggles, ...timerToggles].map(([name]) => [name, queryValue(name) === '1'])
        )
    };
};
const readLag = () => {
    const asked = queryValue('lag');
    return lags.some(([value]) => value === asked) ? asked : '0';
};

// Development only: the real game board with a canned state, at /play?mock=2. The controls' choices are kept in the
// address: &fixture=crowded, &players=2..6 (3 or more is a melee), &long=1, &manual=1, &spectate=1, &crowd=1,
// &limit=1, &clocks=1 and &lag=300|1000|5000. &panel=0 hides the controls.
const MockBoard = () => {
    const [options, setOptions] = useState(readOptions);
    const [lag, setLag] = useState(readLag);
    const [panel] = useState(() => queryValue('panel') !== '0');
    const [boardKey, setBoardKey] = useState(0);
    const state = useRef(null);
    const [store] = useState(() => {
        const created = createFixtureStore();
        forgetOverlays();
        state.current = buildFixture(options);
        loadFixture(created, state.current, options.spectate);
        return created;
    });

    useEffect(() => {
        devLag = Number(lag);
        serverWait.reset();
        predictions.reset();
        setQuery({ lag: lag === '0' ? undefined : lag });
    }, [lag]);

    // Opens the board afresh, so the new state is not taken for a change in the current game
    const open = (next, spectate) => {
        forgetOverlays();
        predictions.reset();
        state.current = next;
        loadFixture(store, next, spectate);
        setBoardKey((key) => key + 1);
    };
    const change = (changes) => {
        const next = { ...options, ...changes };
        next.fixture = fixtureFor(next.fixture, next.players);
        setOptions(next);
        setQuery(next);
        open(buildFixture(next), next.spectate);
    };
    const act = ({ apply, reopen }) => {
        const next = structuredClone(state.current);
        apply(next);
        runTimers(next);
        if (reopen) {
            open(next, options.spectate);
            return;
        }
        state.current = next;
        store.dispatch(receiveGameState(next, viewerOf(options.spectate)));
    };
    return (
        <Provider store={store}>
            <div key={boardKey} className='h-full'>
                <GameBoard />
            </div>
            {panel && (
                <ControlsPanel>
                    <Section title='Players'>
                        <Segmented
                            label='Players'
                            value={options.players}
                            options={playerCounts.map((count) => [count, count])}
                            onChange={(players) => change({ players })}
                        />
                    </Section>
                    <Section title='Scenario'>
                        <div className='flex gap-1'>
                            <select
                                className={selectClass}
                                aria-label='Scenario'
                                value={options.fixture}
                                onChange={(event) => change({ fixture: event.target.value })}
                            >
                                {Object.entries(boardFixtures)
                                    .filter(([, entry]) => suits(entry, options.players))
                                    .map(([key, { label }]) => (
                                        <option key={key} value={key}>
                                            {label}
                                        </option>
                                    ))}
                            </select>
                            <button
                                type='button'
                                className={buttonClass}
                                aria-label='Reset'
                                title='Reset'
                                onClick={() => change({})}
                            >
                                ↻
                            </button>
                        </div>
                        <div className='flex flex-wrap gap-x-3 gap-y-1'>
                            {toggles.map(([name, label]) => (
                                <Toggle
                                    key={name}
                                    label={label}
                                    checked={options[name]}
                                    onChange={(checked) => change({ [name]: checked })}
                                />
                            ))}
                        </div>
                    </Section>
                    <Section title='Timers'>
                        <div className='flex flex-wrap gap-x-3 gap-y-1'>
                            {timerToggles.map(([name, label]) => (
                                <Toggle
                                    key={name}
                                    label={label}
                                    checked={options[name]}
                                    onChange={(checked) => change({ [name]: checked })}
                                />
                            ))}
                        </div>
                    </Section>
                    {Object.entries(fixtureActions).map(([title, actions]) => (
                        <Section key={title} title={title}>
                            <div className='grid grid-cols-2 gap-1'>
                                {Object.entries(actions)
                                    .filter(([, entry]) => suits(entry, options.players))
                                    .map(([name, action]) => (
                                        <button
                                            key={name}
                                            type='button'
                                            className={buttonClass}
                                            data-action={name}
                                            onClick={() => act(action)}
                                        >
                                            {action.label}
                                        </button>
                                    ))}
                            </div>
                        </Section>
                    ))}
                    <Section title='Lag and connection'>
                        <Segmented label='Lag' value={lag} options={lags} onChange={setLag} />
                        <ConnectionToggle />
                    </Section>
                </ControlsPanel>
            )}
        </Provider>
    );
};

export default MockBoard;
