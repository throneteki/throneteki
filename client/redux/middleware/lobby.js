import { io } from 'socket.io-client';
import {
    lobbyConnected,
    lobbyConnectionFailed,
    lobbyDisconnected,
    lobbyReconnecting,
    receiveNewUser,
    receiveUserLeft,
    receiveUsers,
    receiveBanner,
    receiveClearGameState,
    receiveGameState,
    receiveGames,
    receiveLobbyChat,
    receiveMotd,
    receiveNewGame,
    receiveNoChat,
    receiveChatBanned,
    receiveReportCount,
    blockedPlayerRenamed,
    receivePasswordError,
    receiveRemoveGame,
    receiveRemoveMessage,
    receiveUpdateGame,
    startConnecting,
    receiveLobbyMessages,
    sendNewGameMessage,
    sendSelectDeckMessage,
    sendLeaveGameMessage,
    sendStartGameMessage,
    receiveGameError,
    pendingActionTimedOut,
    sendChatMessage,
    sendClearUserSessions,
    sendGetNodeStausMessage,
    sendToggleNodeMessage,
    sendRestartNodeMessage,
    sendMotdMessage,
    receiveHandoff,
    sendJoinGameMessage,
    sendWatchGameMessage,
    sendRemoveGameMessage,
    sendAuthenticateMessage,
    receiveResponseTime,
    sendLobbyChatMessage
} from '../reducers/lobby';
import { receiveNodeStatus } from '../reducers/admin';
import { renamedByModerator, setAuthTokens } from '../reducers/auth';
import { reconnectGameNow, startGameConnecting } from '../reducers/game';
import { createSocketAuth } from '../refreshAuthToken';
import { altArtCollectionChanged, altArtGrantsChanged, apiSlice } from './api';
import { setReportSocket } from '../reportSockets';

const AltArtReloadSpreadMs = 20 * 1000;

const LobbyMessage = Object.freeze({
    ClearGameState: 'cleargamestate',
    GameError: 'gameerror',
    GameState: 'gamestate',
    HandOff: 'handoff',
    LeaveGame: 'leavegame',
    LobbyChat: 'lobbychat',
    LobbyMessages: 'lobbymessages',
    NewGame: 'newgame',
    NewUserMessage: 'newuser',
    NoChat: 'nochat',
    ChatBanned: 'chatbanned',
    ReportCount: 'reportcount',
    BlockedPlayerRenamed: 'blockedplayerrenamed',
    Renamed: 'renamed',
    PongMessage: 'pong',
    UpdateGame: 'updategame',
    UserLeftMessage: 'userleft',
    UsersMessage: 'users',
    RemoveLobbyMessage: 'removelobbymessage',
    RemoveMessage: 'removemessage',
    RemoveGame: 'removegame',
    RemoveGames: 'removegames',
    SelectDeck: 'selectdeck',
    StartGame: 'startgame',
    JoinGame: 'joingame',
    Games: 'games',
    PasswordError: 'passworderror',
    Banner: 'banner',
    Chat: 'chat',
    ClearSessions: 'clearsessions',
    GetNodeStatus: 'getnodestatus',
    ToggleNode: 'togglenode',
    RestartNode: 'restartnode',
    NodeStatus: 'nodestatus',
    Motd: 'motd',
    AltArtsPending: 'altartspending',
    AltArtGrantsChanged: 'altartgrantschanged',
    WatchGame: 'watchgame',
    Authenticate: 'authenticate',
    Ping: 'ping'
});

const LobbyEvent = Object.freeze({
    Connected: 'connect',
    Disconnected: 'disconnect',
    Reconnecting: 'reconnect',
    Error: 'error'
});

const answerTimeout = 15000;

const lobbyMiddleware = (store) => {
    let socket;
    let answerTimer;

    const watchForAnswer = () => {
        clearTimeout(answerTimer);
        const pending = store.getState().lobby.pendingAction;
        if (pending) {
            answerTimer = setTimeout(() => {
                if (store.getState().lobby.pendingAction === pending) {
                    store.dispatch(pendingActionTimedOut());
                }
            }, answerTimeout);
        }
    };

    return (next) => (action) => {
        const isConnectionEstablished = socket && store.getState().lobby.connected;
        const dispatch = store.dispatch;

        if (startConnecting.match(action)) {
            if (socket) {
                socket.disconnect();
                socket = null;
            }

            const sendAuth = createSocketAuth(store);
            let sentToken;

            socket = io(window.location.origin, {
                reconnectionDelayMax: 10000,
                auth: (send) =>
                    sendAuth((auth) => {
                        sentToken = auth.token;
                        send(auth);
                    }),
                query: {
                    version: import.meta.env.VITE_VERSION || 'Local build'
                }
            });
            setReportSocket('lobby', socket);

            socket.on(LobbyEvent.Connected, () => {
                dispatch(lobbyConnected());

                // The token can be renewed while connecting, when there is no connection to send it on
                const { token } = store.getState().auth;
                if (token && token !== sentToken) {
                    socket.emit(LobbyMessage.Authenticate, token);
                }
            });

            socket.on(LobbyEvent.Disconnected, () => {
                dispatch(lobbyDisconnected());
            });

            socket.on(LobbyEvent.Reconnecting, () => {
                dispatch(lobbyReconnecting());
            });

            socket.io.on(LobbyEvent.Error, () => {
                dispatch(lobbyConnectionFailed());
            });

            socket.on(LobbyMessage.Games, (games) => {
                dispatch(receiveGames(games));
            });

            socket.on(LobbyMessage.NewGame, (game) => {
                dispatch(receiveNewGame(game));
            });

            socket.on(LobbyMessage.RemoveGame, (game) => {
                dispatch(receiveRemoveGame(game));
            });

            socket.on(LobbyMessage.UpdateGame, (game) => {
                dispatch(receiveUpdateGame(game));
            });

            socket.on(LobbyMessage.UsersMessage, (users) => {
                dispatch(receiveUsers(users));
            });

            socket.on(LobbyMessage.NewUserMessage, (user) => {
                dispatch(receiveNewUser(user));
            });

            socket.on(LobbyMessage.UserLeftMessage, (user) => {
                dispatch(receiveUserLeft(user));
            });

            socket.on(LobbyMessage.PasswordError, (error) => {
                dispatch(receivePasswordError(error));
            });

            socket.on(LobbyMessage.LobbyChat, (message) => {
                dispatch(receiveLobbyChat(message));
            });

            socket.on(LobbyMessage.LobbyMessages, (messages) => {
                dispatch(receiveLobbyMessages(messages));
            });

            socket.on(LobbyMessage.NoChat, () => {
                dispatch(receiveNoChat());
            });

            socket.on(LobbyMessage.ChatBanned, () => {
                dispatch(receiveChatBanned());
            });

            socket.on(LobbyMessage.ReportCount, (count) => {
                dispatch(receiveReportCount(count));
                dispatch(apiSlice.util.invalidateTags(['Report']));
            });

            socket.on(LobbyMessage.BlockedPlayerRenamed, (rename) => {
                dispatch(blockedPlayerRenamed(rename));
                dispatch(apiSlice.util.invalidateTags(['BlockList']));
            });

            socket.on(LobbyMessage.Renamed, (username) => {
                dispatch(renamedByModerator(username));
            });

            socket.on(LobbyMessage.RemoveMessage, (messageId, deletedBy) => {
                dispatch(receiveRemoveMessage(messageId, deletedBy));
            });

            // A send to up to a thousand accounts tells every player online at once, so each waits
            // a moment at random before reloading
            socket.on(LobbyMessage.AltArtsPending, () => {
                setTimeout(
                    () => dispatch(altArtCollectionChanged()),
                    Math.random() * AltArtReloadSpreadMs
                );
            });

            socket.on(LobbyMessage.AltArtGrantsChanged, () => {
                dispatch(altArtGrantsChanged());
            });

            socket.on(LobbyMessage.Banner, (message) => {
                dispatch(receiveBanner(message));
            });

            socket.on(LobbyMessage.Motd, (message) => {
                dispatch(receiveMotd(message));
            });

            socket.on(LobbyMessage.ClearGameState, () => {
                dispatch(receiveClearGameState());
            });

            socket.on(LobbyMessage.GameError, (error) => {
                dispatch(receiveGameError(error));
            });

            socket.on(LobbyMessage.GameState, (gameState) => {
                dispatch(receiveGameState(gameState, store.getState().auth.user?.username));
            });

            socket.on(LobbyMessage.NodeStatus, (status) => {
                dispatch(receiveNodeStatus(status));
            });

            socket.on(LobbyMessage.Motd, (message) => {
                dispatch(receiveMotd(message));
            });

            setInterval(() => {
                const start = Date.now();

                socket.volatile.emit(LobbyMessage.Ping, () => {
                    const latency = Date.now() - start;
                    dispatch(receiveResponseTime(latency));
                });
            }, 5000);

            socket.on(LobbyMessage.HandOff, (details) => {
                // Use current hostname if address is not provided or undefined
                let url =
                    details.address && details.address !== 'undefined'
                        ? '//' + details.address
                        : '//' + window.location.hostname;
                let standardPorts = [80, 443];
                let state = store.getState();

                dispatch(receiveHandoff(details));

                if (details.port && !standardPorts.some((p) => p === details.port)) {
                    url += ':' + details.port;
                }

                dispatch(setAuthTokens(details.authToken, state.auth.refreshToken));

                // The lobby hands a player's game off again whenever it authenticates them
                const { game } = state;
                const sameGame =
                    game.gameId === details.gameId &&
                    game.node === details.name &&
                    game.host === url;
                if (sameGame && game.connected) {
                    return;
                }
                if (sameGame && game.lost) {
                    if (!game.lost.trying) {
                        dispatch(reconnectGameNow());
                    }
                    return;
                }

                dispatch(startGameConnecting(url, details.name, details.gameId));
            });
        }

        if (!isConnectionEstablished || !socket) {
            next(action);

            return;
        }

        if (sendNewGameMessage.match(action)) {
            socket.emit(LobbyMessage.NewGame, action.payload);
        } else if (sendSelectDeckMessage.match(action)) {
            socket.emit(LobbyMessage.SelectDeck, action.payload);
        } else if (sendLeaveGameMessage.match(action)) {
            socket.emit(LobbyMessage.LeaveGame, action.payload);
        } else if (sendStartGameMessage.match(action)) {
            socket.emit(LobbyMessage.StartGame);
        } else if (sendChatMessage.match(action)) {
            socket.emit(LobbyMessage.Chat, action.payload);
        } else if (sendClearUserSessions.match(action)) {
            socket.emit(LobbyMessage.ClearSessions, action.payload);
        } else if (sendGetNodeStausMessage.match(action)) {
            socket.emit(LobbyMessage.GetNodeStatus);
        } else if (sendToggleNodeMessage.match(action)) {
            socket.emit(LobbyMessage.ToggleNode, action.payload);
        } else if (sendRestartNodeMessage.match(action)) {
            socket.emit(LobbyMessage.RestartNode, action.payload);
        } else if (sendMotdMessage.match(action)) {
            socket.emit(LobbyMessage.Motd, action.payload);
        } else if (sendJoinGameMessage.match(action)) {
            socket.emit(LobbyMessage.JoinGame, action.payload.gameId, action.payload.password);
        } else if (sendWatchGameMessage.match(action)) {
            socket.emit(LobbyMessage.WatchGame, action.payload.gameId, action.payload.password);
        } else if (sendRemoveGameMessage.match(action)) {
            socket.emit(LobbyMessage.RemoveGame, action.payload);
        } else if (sendAuthenticateMessage.match(action)) {
            socket.emit(LobbyMessage.Authenticate, action.payload);
        } else if (sendLobbyChatMessage.match(action)) {
            socket.emit(LobbyMessage.LobbyChat, action.payload);
        }

        const pendingBefore = store.getState().lobby.pendingAction;
        next(action);
        if (store.getState().lobby.pendingAction !== pendingBefore) {
            watchForAnswer();
        }
    };
};

export default lobbyMiddleware;
