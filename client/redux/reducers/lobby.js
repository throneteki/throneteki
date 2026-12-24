import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    games: [],
    users: [],
    messages: [],
    connecting: false,
    connected: false,
    passwordGame: undefined,
    passwordJoinType: undefined,
    passwordError: undefined,
    pendingAction: undefined,
    currentGame: undefined,
    newGame: false,
    eventGameRequest: undefined,
    lobbyError: false,
    chatBannedNotices: 0,
    reportCount: 0,
    blockedFormerNames: {},
    notice: undefined,
    motd: undefined
};

const startPending = (kind, gameIdOf) => (state, action) => {
    state.gameError = undefined;
    state.passwordError = undefined;
    // Nothing is sent without a connection, so nothing would answer
    if (state.connected) {
        state.pendingAction = { kind, gameId: gameIdOf?.(action.payload) };
    }
};

const lobbySlice = createSlice({
    name: 'lobby',
    initialState,
    reducers: (create) => ({
        joinPasswordGame: create.preparedReducer(
            (game, joinType) => {
                return { payload: { game, joinType } };
            },
            (state, action) => {
                state.passwordGame = action.payload.game;
                state.passwordJoinType = action.payload.joinType;
            }
        ),
        cancelPasswordJoin(state) {
            state.passwordGame = undefined;
            state.passwordError = undefined;
            state.passwordJoinType = undefined;
        },
        startNewGame(state) {
            state.newGame = true;
        },
        gameSocketClosed(state) {
            state.currentGame = undefined;
            state.newGame = false;
        },
        cancelNewGame(state) {
            state.newGame = false;
        },
        requestEventGame(state, action) {
            state.eventGameRequest = action.payload;
        },
        clearEventGameRequest(state) {
            state.eventGameRequest = undefined;
        },
        clearChatStatus(state) {
            state.lobbyError = false;
        },
        startConnecting: (state) => {
            state.connecting = true;
        },
        lobbyConnected: (state) => {
            state.connected = true;
            state.connecting = false;
        },
        lobbyDisconnected: (state) => {
            state.pendingAction = undefined;
            state.connecting = false;
            state.connected = false;
        },
        lobbyReconnecting: (state) => {
            state.connecting = true;
            state.connected = false;
        },
        lobbyConnectionFailed: (state) => {
            state.connecting = false;
            state.connected = false;
        },
        receiveGames: (state, action) => {
            state.games = action.payload;

            // If our current game disappeared, clear it out
            if (
                state.currentGame &&
                !state.games.some((game) => game.id === state.currentGame.id)
            ) {
                state.currentGame = undefined;
                state.newGame = false;
            }
        },
        receiveNewGame: (state, action) => {
            if (action.payload.length === 0) {
                return;
            }
            state.games.push(action.payload[0]);
        },
        receiveRemoveGame: (state, action) => {
            const gameIdsToRemove = new Set(action.payload.map((g) => g.id));
            state.games = state.games.filter((game) => !gameIdsToRemove.has(game.id));

            if (state.currentGame && gameIdsToRemove.has(state.currentGame.id)) {
                state.currentGame = undefined;
                state.newGame = false;
                state.pendingAction = undefined;
            }

            if (gameIdsToRemove.has(state.pendingAction?.gameId)) {
                state.pendingAction = undefined;
            }
        },
        receiveUpdateGame: (state, action) => {
            if (action.payload.length === 0) {
                return;
            }
            const game = action.payload[0];

            const index = state.games.findIndex((g) => {
                return g.id === game.id;
            });
            if (index !== -1) {
                state.games[index] = game;
            }
        },
        receiveUsers: (state, action) => {
            state.users = action.payload;
        },
        receiveNewUser: (state, action) => {
            state.users.push(action.payload);
        },
        receiveUserLeft: (state, action) => {
            state.users = state.users.filter((u) => u.username !== action.payload.username);
        },
        receivePasswordError: (state, action) => {
            state.pendingAction = undefined;
            state.passwordError = action.payload;
        },
        receiveLobbyChat: (state, action) => {
            state.messages.push(action.payload);
        },
        receiveLobbyMessages: (state, action) => {
            state.messages = action.payload;
        },
        receiveNoChat: (state) => {
            state.lobbyError = true;
        },
        receiveChatBanned: (state) => {
            state.chatBannedNotices += 1;
        },
        receiveReportCount: (state, action) => {
            state.reportCount = action.payload;
        },
        // Chat already on screen still carries a blocked player's old names
        blockedPlayerRenamed: (state, action) => {
            const { from, to } = action.payload;
            const former = state.blockedFormerNames[from] || [];
            delete state.blockedFormerNames[from];
            state.blockedFormerNames[to] = [...new Set([from, ...former])];
        },
        receiveRemoveMessage: create.preparedReducer(
            (messageId, removedBy) => {
                return { payload: { messageId, removedBy } };
            },
            (state, action) => {
                const message = state.messages.find((m) => m._id === action.payload.messageId);
                if (message) {
                    message.deleted = true;
                    message.deletedBy = action.payload.removedBy;
                }
            }
        ),
        receiveBanner: (state, action) => {
            state.notice = action.payload;
        },
        receiveMotd: (state, action) => {
            state.motd = action.payload;
        },
        receiveClearGameState: (state) => {
            state.pendingAction = undefined;
            state.newGame = false;
            state.currentGame = undefined;
        },
        pendingActionTimedOut: (state) => {
            state.pendingAction = undefined;
            state.gameError = 'The server did not answer in time. Please try again.';
        },
        receiveGameError: (state, action) => {
            state.pendingAction = undefined;
            state.gameError = action.payload;
        },
        receiveHandoff: (state, action) => {
            state.host = action.payload.host;
        },
        receiveGameState: create.preparedReducer(
            (game, username) => {
                return { payload: { game, username } };
            },
            (state, action) => {
                state.currentGame = action.payload.game;
                const kind = state.pendingAction?.kind;
                // The lobby sends the state again as players chat or choose decks before the game starts or is left
                if (kind !== 'Leave' && (kind !== 'Start' || state.currentGame?.started)) {
                    state.pendingAction = undefined;
                }
                const username = action.payload.username;

                if (!state.currentGame) {
                    state.newGame = false;
                    return;
                }

                // After a reload the game state can arrive before checkauth has loaded the user.
                // It is only sent to the game's players and spectators, so keep it.
                if (!username) {
                    state.newGame = !state.currentGame.started;
                    return;
                }

                if (
                    state.currentGame?.spectators.some((spectator) => spectator.name === username)
                ) {
                    return;
                }

                if (
                    !state.currentGame ||
                    !state.currentGame.players[username] ||
                    state.currentGame.players[username].left
                ) {
                    state.currentGame = undefined;
                    state.newGame = false;
                } else if (state.currentGame && !state.currentGame.started) {
                    state.newGame = true;
                }

                if (state.currentGame) {
                    state.passwordGame = undefined;
                    state.passwordJoinType = undefined;
                    state.passwordError = undefined;
                }
            }
        ),
        receiveResponseTime: (state, action) => {
            state.responseTime = action.payload;
        },
        sendNewGameMessage: startPending('New'),
        sendSelectDeckMessage: startPending('Deck'),
        sendStartGameMessage: startPending('Start'),
        sendLeaveGameMessage: startPending('Leave'),
        sendChatMessage: () => {},
        sendClearUserSessions: () => {},
        sendGetNodeStausMessage: () => {},
        sendToggleNodeMessage: () => {},
        sendRestartNodeMessage: () => {},
        sendMotdMessage: () => {},
        sendJoinGameMessage: create.preparedReducer(
            (gameId, password = undefined) => {
                return { payload: { gameId, password } };
            },
            startPending('Join', ({ gameId }) => gameId)
        ),
        sendWatchGameMessage: create.preparedReducer(
            (gameId, password = undefined) => {
                return { payload: { gameId, password } };
            },
            startPending('Watch', ({ gameId }) => gameId)
        ),
        sendRemoveGameMessage: startPending('Remove', (gameId) => gameId),
        sendAuthenticateMessage: () => {},
        sendLobbyChatMessage: () => {}
    })
});

export const {
    startConnecting,
    lobbyConnected,
    lobbyDisconnected,
    lobbyReconnecting,
    lobbyConnectionFailed,
    receiveGames,
    receiveNewGame,
    receiveRemoveGame,
    receiveUpdateGame,
    receiveUsers,
    receiveNewUser,
    receiveUserLeft,
    receivePasswordError,
    receiveLobbyChat,
    receiveLobbyMessages,
    receiveNoChat,
    receiveChatBanned,
    receiveReportCount,
    blockedPlayerRenamed,
    receiveRemoveMessage,
    receiveBanner,
    receiveMotd,
    receiveClearGameState,
    receiveGameState,
    receiveGameError,
    pendingActionTimedOut,
    receiveHandoff,
    receiveResponseTime,
    joinPasswordGame,
    cancelPasswordJoin,
    startNewGame,
    gameSocketClosed,
    cancelNewGame,
    requestEventGame,
    clearEventGameRequest,
    clearChatStatus,
    sendNewGameMessage,
    sendSelectDeckMessage,
    sendStartGameMessage,
    sendLeaveGameMessage,
    sendChatMessage,
    sendClearUserSessions,
    sendGetNodeStausMessage,
    sendToggleNodeMessage,
    sendRestartNodeMessage,
    sendMotdMessage,
    sendJoinGameMessage,
    sendWatchGameMessage,
    sendRemoveGameMessage,
    sendAuthenticateMessage,
    sendLobbyChatMessage
} = lobbySlice.actions;

export default lobbySlice.reducer;
