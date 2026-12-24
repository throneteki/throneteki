import { io } from 'socket.io-client';
import { createNextState } from '@reduxjs/toolkit';

import {
    gameConnected,
    gameConnectionFailed,
    gameConnectionLost,
    gameDisconnected,
    gameReconnecting,
    gameRetryScheduled,
    reconnectGameNow,
    receiveResponseTime,
    sendButtonClickedMessage,
    sendCardClickedMessage,
    sendChangeStatMessage,
    sendConcedeMessage,
    sendDragDropMessage,
    sendGameChatMessage,
    sendLeaveGameMessage,
    sendTypingMessage,
    sendShowDrawDeckMessage,
    sendShuffleDeckMessage,
    sendToggleDupesMessage,
    sendToggleKeywordSettingMessage,
    sendToggleMuteSpectatorsMessage,
    sendToggleManualModeMessage,
    sendReportProblemMessage,
    sendDescribeProblemMessage,
    sendCancelProblemReportMessage,
    sendTogglePromptedActionWindowMessage,
    sendToggleHideResponsesMessage,
    startGameConnecting
} from '../reducers/game';
import {
    receiveChatBanned,
    receiveClearGameState,
    receiveGames,
    receiveGameState,
    receiveRemoveGame
} from '../reducers/lobby';
import { createSocketAuth } from '../refreshAuthToken';
import { setReportSocket } from '../reportSockets';
import { patchGameState } from '../../../shared/gameStateDiff';
import { addClockSample, dropClockSamples, resetClockSync } from '../../clockSync';
import { serverWait } from '../../Components/GameBoard/serverWait';
import {
    applyPredictions,
    predictionFor,
    predictions,
    pressFor
} from '../../Components/GameBoard/predictions';
import { typingStore } from '../../Components/GameBoard/typingStore';
import { UnauthorizedError } from '../../../shared/socketErrors';

const GameEvent = Object.freeze({
    Connected: 'connect',
    Disconnected: 'disconnect',
    ConnectError: 'connect_error',
    ReconnectAttempt: 'reconnect_attempt',
    Error: 'error'
});

const GameMessage = Object.freeze({
    GameState: 'gamestate',
    GameStateDiff: 'gamestatediff',
    Resync: 'resync',
    ToggleKeywordSetting: 'toggleKeywordSetting',
    ToggleDupes: 'toggleDupes',
    TogglePromptedActionWindow: 'togglePromptedActionWindow',
    ToggleHideResponses: 'toggleHideResponses',
    CardClicked: 'cardClicked',
    ShowDrawDeck: 'showDrawDeck',
    ShuffleDeck: 'shuffleDeck',
    DragDrop: 'drop',
    Chat: 'chat',
    ToggleMuteSpectators: 'toggleMuteSpectators',
    ToggleManualMode: 'toggleManualMode',
    ReportProblem: 'reportProblem',
    DescribeProblem: 'describeProblem',
    CancelProblemReport: 'cancelProblemReport',
    ChangeStat: 'changeStat',
    LeaveGame: 'leavegame',
    Concede: 'concede',
    ClearGameState: 'cleargamestate',
    Ping: 'ping',
    Typing: 'typing',
    ChatBanned: 'chatbanned'
});

// Development only: localStorage.simulatedLag = <ms> delays the game socket by that round trip
const simulatedLag = () => {
    if (!import.meta.env.DEV) {
        return 0;
    }

    try {
        return Math.max(0, Number(localStorage.getItem('simulatedLag')) || 0);
    } catch {
        return 0;
    }
};

const gameMiddleware = (store) => {
    let socket;
    let gameState;
    let resyncing = false;
    let lag = 0;
    let left = false;
    let refusedRetry;

    const later = (callback) => (lag > 0 ? setTimeout(callback, lag / 2) : callback());
    const delayed =
        (handler) =>
        (...args) =>
            later(() => handler(...args));

    // The card clicked last, while its click is unanswered: a second click on it would land on the board the
    // first one leaves behind
    let lastClick;
    let prediction;
    let quiet = false;

    const emitGame = (...args) => {
        const seq = serverWait.sent(undefined, { quiet: quiet || left });
        quiet = false;
        if ([prediction].flat().some(Boolean) && gameState) {
            predictions.add(seq, prediction);
            publish();
        }
        prediction = undefined;
        later(() => socket.emit('game', ...args));
        return seq;
    };

    const username = () => store.getState().auth.user?.username;

    const publish = () => {
        store.dispatch(
            receiveGameState(
                applyPredictions(gameState, predictions.list(), username()),
                username()
            )
        );
    };

    const promptId = () => gameState?.players?.[username()]?.promptId;

    const resetPredictions = () => {
        serverWait.reset();
        predictions.reset();
        lastClick = undefined;
    };

    const requestResync = () => {
        gameState = undefined;
        if (!resyncing) {
            resyncing = true;
            later(() => socket.emit(GameMessage.Resync));
        }
    };

    const receiveState = (state) => {
        gameState = state;
        serverWait.handled(state?.handledMessages);
        predictions.handled(
            Number.isInteger(state?.handledMessages) ? serverWait.handledCount() : Infinity
        );
        publish();
    };

    let pingTimer;
    let unansweredSince;
    const ping = () => {
        const pinged = socket;
        if (!pinged?.connected) {
            unansweredSince = undefined;
            return;
        }
        const connection = pinged.id;
        const sent = Date.now();

        // A connection that has stopped answering shows as a growing response time long before the socket gives up on it
        if (unansweredSince !== undefined && sent - unansweredSince >= 5000) {
            store.dispatch(receiveResponseTime(sent - unansweredSince));
        }
        unansweredSince ??= sent;

        later(() =>
            pinged.volatile.emit(
                GameMessage.Ping,
                delayed((serverTime) => {
                    if (pinged !== socket || pinged.id !== connection) {
                        return;
                    }
                    const received = Date.now();
                    unansweredSince = undefined;
                    addClockSample({ sent, received, serverTime });
                    store.dispatch(receiveResponseTime(received - sent));
                })
            )
        );
    };

    return (next) => (action) => {
        const isConnectionEstablished = socket && store.getState().game.connected;
        const dispatch = store.dispatch;

        if (startGameConnecting.match(action)) {
            clearTimeout(refusedRetry);
            if (socket) {
                socket.disconnect();
                socket = null;
            }

            gameState = undefined;
            resyncing = false;
            left = false;
            unansweredSince = undefined;
            lag = simulatedLag();
            resetPredictions();
            resetClockSync();
            typingStore.reset();

            socket = io(`${action.payload.url}`, {
                path: `/${action.payload.name}/socket.io`,
                reconnectionDelayMax: 10000,
                auth: createSocketAuth(store),
                query: {
                    version: import.meta.env.VITE_VERSION || 'Local build'
                }
            });
            setReportSocket('game', socket);

            // socket.io picks each retry's delay from its backoff without saying what it is, so it is caught here
            // to count down to the next try
            const backoff = socket.io.backoff;
            const delayOf = backoff.duration.bind(backoff);
            backoff.duration = () => {
                const delay = delayOf();
                dispatch(gameRetryScheduled(Date.now() + delay));
                return delay;
            };

            socket.on(GameEvent.Connected, () => {
                // The node may have restarted, or be a different one, so a few quick pings find its time
                dropClockSamples();
                unansweredSince = undefined;
                [0, 250, 1000, 2000].forEach((wait) => setTimeout(ping, wait));
                dispatch(gameConnected());
            });

            socket.on(GameEvent.Disconnected, (reason) => {
                gameState = undefined;
                resyncing = false;
                resetPredictions();
                typingStore.reset();
                dispatch(
                    reason === 'io client disconnect' || !store.getState().lobby.currentGame
                        ? gameDisconnected()
                        : gameConnectionLost(reason)
                );
            });

            const connecting = socket;
            socket.on(GameEvent.ConnectError, (error) => {
                dispatch(gameConnectionFailed(error?.message));

                // socket.io does not retry a connection the node refused. The next handshake renews the token.
                if (error?.message === UnauthorizedError && !connecting.active) {
                    clearTimeout(refusedRetry);
                    refusedRetry = setTimeout(() => {
                        if (connecting === socket && !connecting.connected) {
                            dispatch(gameReconnecting());
                            connecting.connect();
                        }
                    }, connecting.io.backoff.duration());
                }
            });

            socket.io.on(GameEvent.ReconnectAttempt, () => {
                dispatch(gameReconnecting());
            });

            socket.io.on(GameEvent.Error, (error) => {
                dispatch(gameConnectionFailed(error?.message));
            });

            socket.on(
                GameMessage.ClearGameState,
                delayed(() => {
                    gameState = undefined;
                    dispatch(receiveClearGameState());
                })
            );

            socket.on(GameMessage.ChatBanned, () => {
                dispatch(receiveChatBanned());
            });

            socket.on(
                GameMessage.Typing,
                delayed((name) => {
                    if (typeof name === 'string') {
                        typingStore.note(name);
                    }
                })
            );

            socket.on(
                GameMessage.GameState,
                delayed((state) => {
                    resyncing = false;
                    receiveState(state);
                })
            );

            socket.on(
                GameMessage.GameStateDiff,
                delayed((delta) => {
                    if (!gameState) {
                        requestResync();
                        return;
                    }

                    let patched;
                    try {
                        patched = createNextState(gameState, (draft) => {
                            patchGameState(draft, delta);
                        });
                    } catch {
                        requestResync();
                        return;
                    }

                    receiveState(patched);
                })
            );

            clearInterval(pingTimer);
            pingTimer = setInterval(ping, 5000);
        }

        // Disconnecting first drops any retry the socket has waiting, so this one goes now and the backoff
        // starts again from it if it fails
        if (reconnectGameNow.match(action)) {
            clearTimeout(refusedRetry);
            next(action);
            if (socket && !socket.connected) {
                socket.disconnect();
                dispatch(gameReconnecting());
                socket.connect();
            }
            return;
        }

        // A lobby that has just restarted does not list the nodes' games yet, so the node is the one to believe
        if (receiveGames.match(action)) {
            const hadGame = !!store.getState().lobby.currentGame;
            next(action);
            const { game, lobby } = store.getState();
            if (hadGame && !lobby.currentGame && game.connected && gameState) {
                publish();
            }
            return;
        }

        if (receiveRemoveGame.match(action) || receiveClearGameState.match(action)) {
            const hadGame = !!store.getState().lobby.currentGame;
            next(action);
            const { game, lobby } = store.getState();
            if (hadGame && !lobby.currentGame && game.lost) {
                socket?.disconnect();
                dispatch(gameDisconnected());
            }
            return;
        }

        if (!isConnectionEstablished || !socket) {
            next(action);

            return;
        }

        prediction = predictionFor(
            action,
            store.getState().lobby.currentGame,
            store.getState().auth.user
        );

        if (sendToggleKeywordSettingMessage.match(action)) {
            emitGame(GameMessage.ToggleKeywordSetting, action.payload.option, action.payload.value);
        } else if (sendToggleDupesMessage.match(action)) {
            emitGame(GameMessage.ToggleDupes, action.payload);
        } else if (sendTogglePromptedActionWindowMessage.match(action)) {
            emitGame(
                GameMessage.TogglePromptedActionWindow,
                action.payload.option,
                action.payload.value
            );
        } else if (sendToggleHideResponsesMessage.match(action)) {
            emitGame(GameMessage.ToggleHideResponses, action.payload.option, action.payload.value);
        } else if (sendCardClickedMessage.match(action)) {
            if (
                prediction?.kind !== 'select' &&
                lastClick?.uuid === action.payload &&
                lastClick.seq > serverWait.handledCount()
            ) {
                return;
            }
            const press = pressFor(
                action,
                store.getState().lobby.currentGame,
                store.getState().auth.user
            );
            prediction = [prediction, press];
            quiet = !press;
            const seq = emitGame(GameMessage.CardClicked, action.payload, promptId());
            lastClick = { uuid: action.payload, seq };
        } else if (sendButtonClickedMessage.match(action)) {
            emitGame(
                action.payload.command,
                action.payload.arg,
                action.payload.method,
                action.payload.promptId
            );
        } else if (sendShowDrawDeckMessage.match(action)) {
            emitGame(GameMessage.ShowDrawDeck, action.payload);
        } else if (sendShuffleDeckMessage.match(action)) {
            emitGame(GameMessage.ShuffleDeck, action.payload);
        } else if (sendDragDropMessage.match(action)) {
            emitGame(
                GameMessage.DragDrop,
                action.payload.uuid,
                action.payload.source,
                action.payload.target,
                action.payload.parentUuid,
                promptId()
            );
        } else if (sendGameChatMessage.match(action)) {
            emitGame(GameMessage.Chat, action.payload);
        } else if (sendTypingMessage.match(action)) {
            later(() => socket.volatile.emit(GameMessage.Typing));
        } else if (sendToggleMuteSpectatorsMessage.match(action)) {
            emitGame(GameMessage.ToggleMuteSpectators);
        } else if (sendToggleManualModeMessage.match(action)) {
            emitGame(GameMessage.ToggleManualMode);
        } else if (sendReportProblemMessage.match(action)) {
            emitGame(GameMessage.ReportProblem);
        } else if (sendDescribeProblemMessage.match(action)) {
            emitGame(GameMessage.DescribeProblem, action.payload.description);
        } else if (sendCancelProblemReportMessage.match(action)) {
            emitGame(GameMessage.CancelProblemReport);
        } else if (sendChangeStatMessage.match(action)) {
            emitGame(GameMessage.ChangeStat, action.payload.type, action.payload.amount);
        } else if (sendLeaveGameMessage.match(action)) {
            emitGame(GameMessage.LeaveGame);
            left = true;
            resetPredictions();

            dispatch(gameDisconnected());
        } else if (sendConcedeMessage.match(action)) {
            emitGame(GameMessage.Concede);
        }

        prediction = undefined;

        next(action);
    };
};

export default gameMiddleware;
