import * as Sentry from '@sentry/react';
import { configureStore } from '@reduxjs/toolkit';
import auth from './redux/reducers/auth.js';
import { apiSlice } from './redux/middleware/api';
import lobbyMiddleware from './redux/middleware/lobby';
import lobby from './redux/reducers/lobby';
import admin from './redux/reducers/admin';
import navigation from './redux/reducers/navigation.js';
import game from './redux/reducers/game.js';
import gameMiddleware from './redux/middleware/game.js';
import flipMiddleware from './redux/middleware/flip.js';
import { actionForSentry, stateForSentry } from './sentryRedux.js';

const sentryReduxEnhancer = Sentry.createReduxEnhancer({
    actionTransformer: actionForSentry,
    stateTransformer: stateForSentry
});
export const store = configureStore({
    reducer: {
        admin,
        api: apiSlice.reducer,
        auth,
        navigation,
        lobby,
        game
    },
    enhancers: (getDefaultEnhancers) => {
        return getDefaultEnhancers().concat(sentryReduxEnhancer);
    },
    middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware()
            .concat(flipMiddleware)
            .concat(apiSlice.middleware)
            .concat(gameMiddleware)
            .concat(lobbyMiddleware)
});
