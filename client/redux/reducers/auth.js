import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    token: undefined,
    refreshToken: undefined,
    user: undefined,
    username: undefined,
    avatarVersion: 0,
    renamedTo: undefined
};

const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: (create) => ({
        profileSaved(state, action) {
            state.token = action.payload.response.token;
        },
        blocklistAdded(state, action) {
            state.user = action.payload.response.user;
            state.username = action.payload.response.user.username;
        },
        blocklistDeleted(state, action) {
            state.user = action.payload.response.user;
            state.username = action.payload.response.user.username;
        },
        accountLoggedIn: create.preparedReducer(
            (user, token, refreshToken) => {
                return { payload: { user, token, refreshToken } };
            },
            (state, action) => {
                localStorage.setItem('token', action.payload.token);
                localStorage.setItem('refreshToken', JSON.stringify(action.payload.refreshToken));

                state.token = action.payload.token;
                state.refreshToken = action.payload.refreshToken;
                state.user = action.payload.user;
            }
        ),
        accountLoggedOut(state) {
            localStorage.removeItem('token');
            localStorage.removeItem('refreshToken');
            state.token = undefined;
            state.refreshToken = undefined;
            state.user = undefined;
        },
        setAuthTokens: create.preparedReducer(
            (token, refreshToken) => {
                return { payload: { token, refreshToken } };
            },
            (state, action) => {
                localStorage.setItem('token', action.payload.token);
                if (action.payload.refreshToken) {
                    localStorage.setItem(
                        'refreshToken',
                        JSON.stringify(action.payload.refreshToken)
                    );
                }
                state.token = action.payload.token;
                state.refreshToken = action.payload.refreshToken;
            }
        ),
        renamedByModerator(state, action) {
            localStorage.removeItem('token');
            localStorage.removeItem('refreshToken');
            state.token = undefined;
            state.refreshToken = undefined;
            state.user = undefined;
            state.renamedTo = action.payload;
        },
        renameNoticed(state) {
            state.renamedTo = undefined;
        },
        termsAccepted(state) {
            if (state.user) {
                state.user.mustAcceptTerms = false;
            }
        },
        avatarUpdated(state) {
            state.avatarVersion += 1;
        },
        setUser(state, action) {
            if (!action.payload) {
                state.user = action.payload;
                return;
            }

            state.user = {
                ...(state.user || {}),
                ...action.payload,
                permissions: {
                    ...((state.user && state.user.permissions) || {}),
                    ...((action.payload && action.payload.permissions) || {})
                },
                settings: {
                    ...((state.user && state.user.settings) || {}),
                    ...((action.payload && action.payload.settings) || {})
                }
            };

            if (Object.prototype.hasOwnProperty.call(action.payload, 'patreon')) {
                state.user.patreon = action.payload.patreon;
            }
        }
    })
});

export const {
    profileSaved,
    blocklistAdded,
    blocklistDeleted,
    accountLoggedIn,
    accountLoggedOut,
    setAuthTokens,
    setUser,
    avatarUpdated,
    renamedByModerator,
    renameNoticed,
    termsAccepted
} = authSlice.actions;

export default authSlice.reducer;
