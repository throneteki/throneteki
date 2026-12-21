import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { Provider, useDispatch, useSelector, useStore } from 'react-redux';
import { configureStore, createNextState } from '@reduxjs/toolkit';
import auth, { setUser } from '../redux/reducers/auth.js';
import lobby, { receiveGameState } from '../redux/reducers/lobby';
import game, {
    gameConnected,
    gameConnectionFailed,
    gameConnectionLost,
    gameReconnecting,
    gameRetryScheduled,
    reconnectGameNow,
    sendButtonClickedMessage,
    sendCardClickedMessage,
    sendDragDropMessage
} from '../redux/reducers/game.js';
import navigation from '../redux/reducers/navigation.js';
import admin from '../redux/reducers/admin';
import { apiSlice } from '../redux/middleware/api';
import { serverWait } from '../Components/GameBoard/serverWait';
import { inTurn, playSteps, showSteps } from '../Components/GameBoard/stateSteps';
import {
    applyPredictions,
    predictionFor,
    predictions,
    pressFor
} from '../Components/GameBoard/predictions';
import flipMiddleware from '../redux/middleware/flip.js';
import { patchGameState } from '../../shared/gameStateDiff';
import GameBoard from '../Components/GameBoard/GameBoard';
import DeviceReport from './DeviceReport';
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

let devLag = 0;
let devTruth;
let devRetry;
let devViewer = fixtureUsername;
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
// The board tests (test/board) run the real engine in their own process and answer the board's messages through
// window.__engine, as a game node would
const engineMessage = (action, promptId) => {
    const { payload } = action;
    if (sendCardClickedMessage.match(action)) {
        return ['cardClicked', payload, promptId];
    }
    if (sendButtonClickedMessage.match(action)) {
        return [payload.command, payload.arg, payload.method, payload.promptId];
    }
    if (sendDragDropMessage.match(action)) {
        return ['drop', payload.uuid, payload.source, payload.target, payload.parentUuid, promptId];
    }
    return null;
};

let lastEngineClick;
const engineTurns = inTurn();
const sendToEngine = (store, action) => {
    const user = store.getState().auth.user;
    const shown = store.getState().lobby.currentGame;
    const message = engineMessage(action, devTruth?.players?.[user?.username]?.promptId);
    if (!message) {
        return;
    }
    const prediction = predictionFor(action, shown, user);
    const clicked = sendCardClickedMessage.match(action);
    if (
        clicked &&
        prediction?.kind !== 'select' &&
        lastEngineClick?.uuid === action.payload &&
        lastEngineClick.seq > serverWait.handledCount()
    ) {
        return;
    }
    const press = pressFor(action, shown, user);
    const seq = serverWait.sent(undefined, { quiet: clicked && !press });
    if (clicked) {
        lastEngineClick = { uuid: action.payload, seq };
    }
    predictions.add(seq, [prediction, press]);
    if (predictions.list().some((one) => one.seq === seq)) {
        store.dispatch(receiveGameState(devTruth, user?.username));
    }
    window
        .__engine(message)
        .then((delta) => window.mockBoard.patch(delta))
        .catch((error) => console.error(error))
        .finally(() => {
            serverWait.handled(seq);
            predictions.handled(seq);
        });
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
    if (action.type.startsWith('game/send') && window.__engine) {
        sendToEngine(store, action);
        return next(action);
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

const createFixtureStore = () =>
    configureStore({
        reducer: { admin, api: apiSlice.reducer, auth, navigation, lobby, game },
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware({ serializableCheck: false, immutableCheck: false })
                .concat(lagMiddleware)
                .concat(flipMiddleware)
                .concat(apiSlice.middleware)
    });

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

const loadFixture = (store, state, viewer) => {
    devViewer = viewer;
    store.dispatch(
        setUser({
            username: viewer,
            permissions: {},
            settings: {}
        })
    );
    store.dispatch(receiveGameState(state, viewer));
    fillCards(store, cardsOf(state));
    loadPackCards().then((cards) => setCards(store, { ...knownCards(store), ...cards }));
};

const knownCards = (store) => store.getState().api.queries['getCards({})']?.data;
const setCards = (store, cards) =>
    store.dispatch(apiSlice.util.upsertQueryData('getCards', {}, cards));
const fillCards = (store, cards) => setCards(store, { ...cards, ...knownCards(store) });

const packFiles = import.meta.glob('../../throneteki-json-data/packs/*.json', {
    import: 'default'
});
let packCards;
const loadPackCards = () =>
    (packCards ??= Promise.all(Object.values(packFiles).map((load) => load())).then((packs) =>
        Object.fromEntries(
            packs.flatMap((pack) =>
                pack.cards.map((card) => [card.code, { ...card, packCode: pack.code }])
            )
        )
    ));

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
        <div className='text-[0.625rem] font-semibold uppercase tracking-wider text-ink-faint'>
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
const actionKindKey = 'mock-controls-actions';
const readActionKind = () => {
    try {
        const kind = localStorage.getItem(actionKindKey);
        return fixtureActions[kind] ? kind : Object.keys(fixtureActions)[0];
    } catch {
        return Object.keys(fixtureActions)[0];
    }
};

const readLag = () => {
    const asked = queryValue('lag');
    return lags.some(([value]) => value === asked) ? asked : '0';
};

// Development only: the real game board with a canned state, at /play?mock=2. The controls' choices are kept in the
// address: &fixture=crowded, &players=2..6 (3 or more is a melee), &long=1, &manual=1, &spectate=1, &crowd=1,
// &limit=1, &clocks=1 and &lag=300|1000|5000. &panel=0 hides the controls.
const MockBoard = () => {
    const appStore = useStore();
    const [options, setOptions] = useState(readOptions);
    const [lag, setLag] = useState(readLag);
    const [actionKind, setActionKind] = useState(readActionKind);
    const chooseActionKind = (kind) => {
        setActionKind(kind);
        try {
            localStorage.setItem(actionKindKey, kind);
        } catch {
            // It is then chosen for this visit only
        }
    };
    const [panel] = useState(() => queryValue('panel') !== '0');
    const [boardKey, setBoardKey] = useState(0);
    const state = useRef(null);
    const [store] = useState(() => {
        const created = createFixtureStore();
        forgetOverlays();
        state.current = buildFixture(options);
        loadFixture(created, state.current, viewerOf(options.spectate));
        return created;
    });

    // The card preview on hover belongs to the site, outside the board's own store
    useEffect(() => {
        let shared;
        const share = () => {
            const cards = knownCards(store);
            if (cards && cards !== shared) {
                shared = cards;
                setCards(appStore, cards);
            }
        };
        share();
        return store.subscribe(share);
    }, [store, appStore]);

    useEffect(() => {
        devLag = Number(lag);
        serverWait.reset();
        predictions.reset();
        setQuery({ lag: lag === '0' ? undefined : lag });
    }, [lag]);

    const open = (next, viewer) => {
        forgetOverlays();
        predictions.reset();
        serverWait.reset();
        state.current = next;
        loadFixture(store, next, viewer);
        setBoardKey((key) => key + 1);
    };
    const change = (changes) => {
        const next = { ...options, ...changes };
        next.fixture = fixtureFor(next.fixture, next.players);
        setOptions(next);
        setQuery(next);
        open(buildFixture(next), viewerOf(next.spectate));
    };
    const act = ({ apply, steps, reopen }) => {
        // Like the game's own updates, cards that do not change keep their objects
        const applied = (from, change) =>
            createNextState(from, (draft) => {
                change(draft);
                runTimers(draft);
            });
        if (steps) {
            const states = [];
            for (const step of steps) {
                states.push(applied(states.at(-1) ?? state.current, step));
            }
            const last = states.pop();
            engineTurns.run(() =>
                showSteps(states, { show, current: () => true }).then(() => show(last))
            );
            return;
        }
        const next = applied(state.current, apply);
        if (reopen) {
            open(next, devViewer);
            return;
        }
        state.current = next;
        store.dispatch(receiveGameState(next, devViewer));
    };
    const show = (next) => {
        state.current = next;
        fillCards(store, cardsOf(state.current));
        store.dispatch(receiveGameState(state.current, devViewer));
    };
    const patched = (from, delta) =>
        createNextState(from, (draft) => {
            patchGameState(draft, delta);
        });
    const patch = (delta) =>
        engineTurns.run(() => {
            if (!delta?.steps) {
                show(delta ? patched(state.current, delta) : state.current);
                return;
            }
            return playSteps(state.current, delta, {
                patch: patched,
                show,
                current: () => true
            }).then((next) => show(next));
        });
    const openRef = useRef(open);
    openRef.current = open;
    const patchRef = useRef(patch);
    patchRef.current = patch;
    const actRef = useRef(act);
    actRef.current = act;
    useEffect(() => {
        window.mockBoard = {
            state: () => structuredClone(state.current),
            apply: (apply, reopen = false) => actRef.current({ apply, reopen }),
            load: (next, viewer) => openRef.current(next, viewer),
            patch: (delta) => patchRef.current(delta),
            store: () => store.getState(),
            cards: (cards) => setCards(store, cards),
            settings: (settings) =>
                store.dispatch(setUser({ ...store.getState().auth.user, settings }))
        };
        return () => delete window.mockBoard;
    }, [store]);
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
                    <Section title='Actions'>
                        <select
                            aria-label='Kind of action'
                            className={selectClass}
                            value={actionKind}
                            onChange={(event) => chooseActionKind(event.target.value)}
                        >
                            {Object.keys(fixtureActions).map((title) => (
                                <option key={title} value={title}>
                                    {title}
                                </option>
                            ))}
                        </select>
                        <div className='grid grid-cols-2 gap-1'>
                            {Object.entries(fixtureActions[actionKind])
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
                    <Section title='Lag and connection'>
                        <Segmented label='Lag' value={lag} options={lags} onChange={setLag} />
                        <ConnectionToggle />
                        <DeviceReport />
                    </Section>
                </ControlsPanel>
            )}
        </Provider>
    );
};

export default MockBoard;
