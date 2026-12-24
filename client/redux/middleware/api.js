import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { accountLoggedIn } from '../reducers/auth';
import { sendAuthenticateMessage } from '../reducers/lobby';
import { navigate } from '../reducers/navigation';

const TagTypes = {
    Card: 'Card',
    News: 'News',
    Deck: 'Deck',
    DeckTags: 'DeckTags',
    Event: 'Event',
    RestrictedList: 'RestrictedList',
    Pack: 'Pack',
    Faction: 'Faction',
    Session: 'Session',
    BlockList: 'BlockList',
    User: 'User',
    BanList: 'BanList',
    AbuseBlock: 'AbuseBlock',
    ProblemReport: 'ProblemReport',
    Banner: 'Banner',
    AltArt: 'AltArt',
    AltArtGrant: 'AltArtGrant',
    AltArtCollection: 'AltArtCollection',
    ThronesDbStatus: 'ThronesDbStatus',
    ThronesDbDecks: 'ThronesDbDecks',
    Report: 'Report'
};

const refreshThronesDbStatusOnError = async (_arg, { dispatch, queryFulfilled }) => {
    try {
        await queryFulfilled;
    } catch {
        dispatch(apiSlice.util.invalidateTags([TagTypes.ThronesDbStatus]));
    }
};

const baseQuery = fetchBaseQuery({
    baseUrl: '/api',
    prepareHeaders: (headers, { getState }) => {
        headers.set('authorization', `Bearer ${getState().auth.token}`);

        return headers;
    },
    paramsSerializer: (params) => {
        const queryStr = new URLSearchParams();

        for (const param in params) {
            if (!Array.isArray(params[param])) {
                if (params[param]) {
                    queryStr.append(param, params[param]);
                }
            } else {
                let index = 0;
                for (const arrayVal of params[param]) {
                    for (const arrayParam in arrayVal) {
                        if (arrayVal[arrayParam]) {
                            queryStr.append(
                                `${param}[${index}].${arrayParam}`,
                                arrayVal[arrayParam]
                            );
                        }
                    }

                    index++;
                }
            }
        }
        return queryStr.toString();
    }
});

const baseQueryWithReauth = async (args, api, extraOptions) => {
    let result = await baseQuery(args, api, extraOptions);

    if (result.error && result.error.originalStatus === 401) {
        // try to get a new token
        const refreshResult = await baseQuery(
            {
                url: '/account/token',
                method: 'POST',
                body: { token: api.getState().auth.refreshToken }
            },
            api,
            extraOptions
        );

        if (refreshResult.data?.success) {
            api.dispatch(
                accountLoggedIn(
                    refreshResult.data.data.user,
                    refreshResult.data.data.token,
                    api.getState().auth.refreshToken
                )
            );

            api.dispatch(sendAuthenticateMessage(refreshResult.data.data.token));

            result = await baseQuery(args, api, extraOptions);
        } else {
            api.dispatch(navigate('/login'));
        }
    } else if (!result.error && !result?.data.success) {
        return {
            error: result.data.message || 'An unknown error occured. Please try again later.'
        };
    }

    if (
        api.endpoint === 'getDecks' ||
        api.endpoint === 'getAllNews' ||
        api.endpoint === 'getProblemReports'
    ) {
        return result;
    }

    if (result.data) {
        return { data: result.data.data, success: result.data.success };
    }

    return result;
};

export const apiSlice = createApi({
    baseQuery: baseQueryWithReauth,
    tagTypes: Object.values(TagTypes),
    endpoints: (builder) => ({
        getNews: builder.query({
            query: () => ({
                url: '/news'
            }),
            providesTags: (result = { data: [] }) => [
                TagTypes.News,
                ...(result.data || []).map(({ id }) => ({ type: TagTypes.News, id }))
            ]
        }),
        getAllNews: builder.query({
            query: () => ({
                url: '/news/all'
            }),
            providesTags: (result = { data: [] }) => [
                TagTypes.News,
                ...(result.data || []).map(({ id }) => ({ type: TagTypes.News, id }))
            ]
        }),
        verifyAuthentication: builder.query({
            query: () => ({ url: '/account/checkauth', method: 'POST' })
        }),
        loginAccount: builder.mutation({
            query: ({ username, password }) => ({
                url: `/account/login`,
                method: 'POST',
                body: { username: username, password: password }
            })
        }),
        getStandaloneDecks: builder.query({
            query: (loadOptions) => {
                return {
                    url: '/standalone-decks',
                    params: {
                        pageSize: loadOptions.pageSize,
                        pageNumber: loadOptions.pageIndex,
                        sorting: loadOptions.sorting,
                        filters: loadOptions.columnFilters,
                        format: loadOptions.format,
                        variant: loadOptions.variant,
                        legality: loadOptions.legality,
                        eventId: loadOptions.eventId
                    }
                };
            },
            providesTags: (result = { data: [] }) => [
                TagTypes.Deck,
                ...(result.data || [].map(({ _id }) => ({ type: TagTypes.Deck, _id })))
            ]
        }),
        getDecks: builder.query({
            query: (loadOptions) => {
                return {
                    url: '/decks',
                    params: {
                        pageSize: loadOptions.pageSize,
                        pageNumber: loadOptions.pageIndex,
                        sorting: loadOptions.sorting,
                        filters:
                            loadOptions.tags?.length > 0
                                ? [
                                      ...loadOptions.columnFilters,
                                      { id: 'tags', value: loadOptions.tags }
                                  ]
                                : loadOptions.columnFilters,
                        format: loadOptions.format,
                        variant: loadOptions.variant,
                        legality: loadOptions.legality,
                        eventId: loadOptions.eventId
                    }
                };
            },
            providesTags: (result = { data: [] }) => [
                TagTypes.Deck,
                ...result.data.map(({ _id }) => ({ type: TagTypes.Deck, _id }))
            ]
        }),
        getCards: builder.query({
            query: () => '/cards',
            providesTags: (result = { data: [] }) => [
                TagTypes.Card,
                ...(result.data || [].map(({ code }) => ({ type: TagTypes.Card, code })))
            ]
        }),
        getRestrictedList: builder.query({
            query: () => '/restricted-list',
            providesTags: (result = { data: [] }) => [
                TagTypes.RestrictedList,
                ...(result.data || [].map(({ code }) => ({ type: TagTypes.RestrictedList, code })))
            ]
        }),
        getEvents: builder.query({
            query: () => '/events',
            providesTags: (result = { data: [] }) => [
                TagTypes.Event,
                ...(result.data || [].map(({ _id }) => ({ type: TagTypes.Event, _id })))
            ]
        }),
        getPacks: builder.query({
            query: () => '/packs',
            providesTags: (result = { data: [] }) => [
                TagTypes.Pack,
                ...(result.data || [].map(({ code }) => ({ type: TagTypes.Pack, code })))
            ]
        }),
        addDeck: builder.mutation({
            query: (deck) => ({
                url: '/decks/',
                method: 'POST',
                body: deck
            }),
            invalidatesTags: [TagTypes.Deck]
        }),
        deleteDeck: builder.mutation({
            query: (deckId) => ({
                url: `/decks/${deckId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.Deck, TagTypes.DeckTags]
        }),
        deleteDecks: builder.mutation({
            query: (deckIds) => ({
                url: '/decks',
                method: 'DELETE',
                body: {
                    deckIds: deckIds
                }
            }),
            invalidatesTags: [TagTypes.Deck, TagTypes.DeckTags]
        }),
        getDeck: builder.query({
            query: (loadOptions) => {
                return {
                    url: `/decks/${loadOptions.deckId}`,
                    params: {
                        format: loadOptions.format,
                        variant: loadOptions.variant,
                        legality: loadOptions.legality,
                        eventId: loadOptions.eventId
                    }
                };
            },
            providesTags: (_result, _error, arg) => [{ type: TagTypes.Deck, _id: arg }]
        }),
        saveDeck: builder.mutation({
            query: (deck) => ({
                url: `/decks/${deck._id}`,
                method: 'PUT',
                body: deck
            }),
            invalidatesTags: (result, error, arg) => [{ type: TagTypes.Deck, _id: arg._id }]
        }),
        toggleDeckFavourite: builder.mutation({
            query: (deckId) => ({
                url: `/decks/${deckId}/toggleFavourite`,
                method: 'POST'
            }),
            invalidatesTags: (result, error, arg) => [{ type: TagTypes.Deck, _id: arg._id }]
        }),
        getDeckTags: builder.query({
            query: () => '/tags',
            providesTags: [TagTypes.DeckTags]
        }),
        addDeckTag: builder.mutation({
            query: ({ deckId, name }) => ({
                url: `/decks/${deckId}/tags`,
                method: 'POST',
                body: { name }
            }),
            invalidatesTags: [TagTypes.DeckTags, TagTypes.Deck]
        }),
        removeDeckTag: builder.mutation({
            query: ({ deckId, tagId }) => ({
                url: `/decks/${deckId}/tags/${tagId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.DeckTags, TagTypes.Deck]
        }),
        setDeckTagColour: builder.mutation({
            query: ({ tagId, colour }) => ({
                url: `/tags/${tagId}`,
                method: 'PUT',
                body: { colour }
            }),
            invalidatesTags: [TagTypes.DeckTags, TagTypes.Deck]
        }),
        saveProfile: builder.mutation({
            query: ({ username, profile }) => ({
                url: `/account/${username}`,
                method: 'PUT',
                body: profile
            })
        }),
        updateAvatar: builder.mutation({
            query: (userId) => ({
                url: `/account/${userId}/updateavatar`,
                method: 'POST'
            })
        }),
        uploadBackground: builder.mutation({
            query: ({ username, image }) => ({
                url: `/account/${username}/background`,
                method: 'PUT',
                body: image,
                headers: { 'content-type': image.type }
            })
        }),
        removeBackground: builder.mutation({
            query: (username) => ({
                url: `/account/${username}/background`,
                method: 'DELETE'
            })
        }),
        unlinkPatreon: builder.mutation({
            query: () => ({
                url: '/account/unlinkPatreon',
                method: 'POST'
            })
        }),
        getUserSessions: builder.query({
            query: (username) => `/account/${username}/sessions`,
            providesTags: (result = { data: [] }) => [
                TagTypes.Session,
                ...(result.data || []).map(({ id }) => ({ type: TagTypes.Session, id }))
            ]
        }),
        removeSession: builder.mutation({
            query: ({ username, sessionId }) => ({
                url: `/account/${username}/sessions/${sessionId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.Session]
        }),
        getBlockList: builder.query({
            query: (username) => `/account/${username}/blocklist`,
            providesTags: (result = { data: [] }) => [
                TagTypes.BlockList,
                ...(result.data || []).map(({ id }) => ({ type: TagTypes.BlockList, id }))
            ]
        }),
        addBlockListEntry: builder.mutation({
            query: ({ username, blockedUsername }) => ({
                url: `/account/${username}/blocklist`,
                method: 'POST',
                body: { username: blockedUsername }
            }),
            invalidatesTags: [TagTypes.BlockList]
        }),
        removeBlockListEntry: builder.mutation({
            query: ({ username, blockedUsername }) => ({
                url: `/account/${username}/blocklist/${blockedUsername}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.BlockList]
        }),
        logoutAccount: builder.mutation({
            query: (tokenId) => ({
                url: '/account/logout',
                method: 'POST',
                body: { tokenId: tokenId }
            })
        }),
        getUser: builder.query({
            query: (username) => `/user/${username}`,
            providesTags: (_result, _error, username) => [{ type: TagTypes.User, id: username }]
        }),
        getUserAbuseProfile: builder.query({
            query: (username) => `/user/${username}/abuse-profile`,
            providesTags: (_result, _error, arg) => [{ type: TagTypes.User, id: `${arg}-abuse` }]
        }),
        saveUser: builder.mutation({
            query: (user) => ({
                url: `/user/${user.username}`,
                method: 'PUT',
                body: user
            }),
            invalidatesTags: (_result, _error, arg) => [{ type: TagTypes.User, id: arg.username }]
        }),
        restrictUser: builder.mutation({
            query: ({ username, days = 7, reason }) => ({
                url: `/user/${username}/restrict`,
                method: 'POST',
                body: { days, reason }
            }),
            invalidatesTags: (_result, _error, arg) => [
                { type: TagTypes.User, id: `${arg.username}-abuse` },
                TagTypes.User
            ]
        }),
        unrestrictUser: builder.mutation({
            query: ({ username, reason }) => ({
                url: `/user/${username}/unrestrict`,
                method: 'POST',
                body: { reason }
            }),
            invalidatesTags: (_result, _error, arg) => [
                { type: TagTypes.User, id: `${arg.username}-abuse` },
                TagTypes.User
            ]
        }),
        blockUserCluster: builder.mutation({
            query: ({ username, reason }) => ({
                url: `/user/${username}/block-cluster`,
                method: 'POST',
                body: { reason }
            }),
            invalidatesTags: (_result, _error, arg) => [
                TagTypes.AbuseBlock,
                { type: TagTypes.User, id: `${arg.username}-abuse` },
                TagTypes.User
            ]
        }),
        addNews: builder.mutation({
            query: (newsText) => ({
                url: '/news',
                method: 'POST',
                body: { text: newsText }
            }),
            invalidatesTags: [TagTypes.News]
        }),
        deleteNews: builder.mutation({
            query: (id) => ({
                url: `/news/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.News]
        }),
        saveNews: builder.mutation({
            query: ({ id, text }) => ({
                url: `/news/${id}`,
                method: 'PUT',
                body: { text }
            }),
            invalidatesTags: [TagTypes.News]
        }),
        getBanners: builder.query({
            query: () => '/banners',
            providesTags: [TagTypes.Banner]
        }),
        getAllBanners: builder.query({
            query: () => '/banners/all',
            providesTags: [TagTypes.Banner]
        }),
        // Saving a banner can take two requests, so the editor refreshes the banners itself with
        // bannersChanged once both have finished
        addBanner: builder.mutation({
            query: (banner) => ({
                url: '/banners',
                method: 'POST',
                body: banner
            })
        }),
        saveBanner: builder.mutation({
            query: ({ id, banner }) => ({
                url: `/banners/${id}`,
                method: 'PUT',
                body: banner
            })
        }),
        deleteBanner: builder.mutation({
            query: (id) => ({
                url: `/banners/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.Banner]
        }),
        uploadBannerImage: builder.mutation({
            query: ({ id, image }) => ({
                url: `/banners/${id}/image`,
                method: 'PUT',
                body: image,
                headers: { 'content-type': image.type }
            })
        }),
        getAltArts: builder.query({
            query: ({ statuses, search, page, pageSize }) => ({
                url: '/alt-arts',
                params: { statuses: statuses.join(','), search, page, pageSize }
            }),
            providesTags: [TagTypes.AltArt]
        }),
        getAltArtOptions: builder.query({
            query: (status) => ({ url: '/alt-arts/options', params: { status } }),
            providesTags: [TagTypes.AltArt]
        }),
        getAltArt: builder.query({
            query: (id) => `/alt-arts/${id}`,
            providesTags: [TagTypes.AltArt]
        }),
        addAltArt: builder.mutation({
            query: (art) => ({ url: '/alt-arts', method: 'POST', body: art }),
            invalidatesTags: [TagTypes.AltArt]
        }),
        saveAltArt: builder.mutation({
            query: ({ id, art }) => ({ url: `/alt-arts/${id}`, method: 'PUT', body: art }),
            invalidatesTags: [TagTypes.AltArt]
        }),
        setAltArtStatus: builder.mutation({
            query: ({ id, action }) => ({ url: `/alt-arts/${id}/${action}`, method: 'POST' }),
            invalidatesTags: [TagTypes.AltArt]
        }),
        deleteAltArt: builder.mutation({
            query: (id) => ({ url: `/alt-arts/${id}`, method: 'DELETE' }),
            invalidatesTags: [TagTypes.AltArt]
        }),
        previewAltArtRecipients: builder.mutation({
            query: ({ id, usernames }) => ({
                url: `/alt-arts/${id}/grants/preview`,
                method: 'POST',
                body: { usernames }
            })
        }),
        sendAltArt: builder.mutation({
            query: ({ id, ...body }) => ({ url: `/alt-arts/${id}/grants`, method: 'POST', body }),
            invalidatesTags: [TagTypes.AltArt, TagTypes.AltArtGrant]
        }),
        generateAltArtCodes: builder.mutation({
            query: ({ id, ...body }) => ({ url: `/alt-arts/${id}/codes`, method: 'POST', body }),
            invalidatesTags: [TagTypes.AltArt, TagTypes.AltArtGrant]
        }),
        getAltArtGrants: builder.query({
            query: ({ artId, statuses, methods, username, page, pageSize }) => ({
                url: '/alt-art-grants',
                params: {
                    art: artId,
                    statuses: statuses.join(','),
                    methods: methods.join(','),
                    username,
                    page,
                    pageSize
                }
            }),
            providesTags: [TagTypes.AltArtGrant]
        }),
        getAltArtGrantTotals: builder.query({
            query: (artId) => ({ url: '/alt-art-grants/totals', params: { art: artId } }),
            providesTags: [TagTypes.AltArtGrant]
        }),
        revokeAltArtGrant: builder.mutation({
            query: ({ id, reason }) => ({
                url: `/alt-art-grants/${id}/revoke`,
                method: 'POST',
                body: { reason }
            }),
            invalidatesTags: [TagTypes.AltArt, TagTypes.AltArtGrant, TagTypes.AltArtCollection]
        }),
        deleteAltArtCode: builder.mutation({
            query: (id) => ({ url: `/alt-art-grants/${id}`, method: 'DELETE' }),
            invalidatesTags: [TagTypes.AltArt, TagTypes.AltArtGrant]
        }),
        getAltArtCollection: builder.query({
            query: (username) => `/account/${encodeURIComponent(username)}/alt-arts`,
            providesTags: [TagTypes.AltArtCollection]
        }),
        redeemAltArtGrant: builder.mutation({
            query: ({ username, id }) => ({
                url: `/account/${encodeURIComponent(username)}/alt-arts/${id}/redeem`,
                method: 'POST'
            }),
            invalidatesTags: [TagTypes.AltArtCollection]
        }),
        redeemAltArtCode: builder.mutation({
            query: ({ username, code }) => ({
                url: `/account/${encodeURIComponent(username)}/alt-arts/redeem-code`,
                method: 'POST',
                body: { code }
            }),
            invalidatesTags: [TagTypes.AltArtCollection]
        }),
        setAltArtInUse: builder.mutation({
            query: ({ username, cardCode, grantId }) => ({
                url: `/account/${encodeURIComponent(username)}/alt-arts/in-use`,
                method: 'PUT',
                body: { cardCode, grantId }
            }),
            invalidatesTags: [TagTypes.AltArtCollection]
        }),
        getBanList: builder.query({
            query: () => '/banlist',
            providesTags: (result = { data: [] }) => [
                TagTypes.BanList,
                ...(result.data || []).map(({ id }) => ({ type: TagTypes.BanList, id }))
            ]
        }),
        addBanListEntry: builder.mutation({
            query: (ip) => ({
                url: '/banlist',
                method: 'POST',
                body: { ip: ip }
            }),
            invalidatesTags: [TagTypes.BanList]
        }),
        removeBanListEntry: builder.mutation({
            query: (id) => ({
                url: `/banlist/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.BanList]
        }),
        acceptTerms: builder.mutation({
            query: () => ({ url: '/account/terms', method: 'POST' })
        }),
        getReports: builder.query({
            query: ({ status, page }) => ({ url: '/reports', params: { status, page } }),
            providesTags: [TagTypes.Report]
        }),
        resolveReport: builder.mutation({
            query: ({ id, status, note, deleteMessage }) => ({
                url: `/reports/${id}`,
                method: 'PATCH',
                body: { status, note, deleteMessage }
            }),
            invalidatesTags: [TagTypes.Report]
        }),
        setChatBanned: builder.mutation({
            query: ({ username, chatBanned }) => ({
                url: `/reports/users/${encodeURIComponent(username)}/chatban`,
                method: 'PUT',
                body: { chatBanned }
            }),
            invalidatesTags: [TagTypes.Report]
        }),
        forceRename: builder.mutation({
            query: ({ username, newUsername }) => ({
                url: `/reports/users/${encodeURIComponent(username)}/rename`,
                method: 'PUT',
                body: { username: newUsername }
            }),
            invalidatesTags: [TagTypes.Report]
        }),
        getProblemReports: builder.query({
            query: (loadOptions) => ({
                url: '/problem-reports',
                params: {
                    pageSize: loadOptions.pageSize,
                    pageNumber: loadOptions.pageIndex,
                    sorting: loadOptions.sorting,
                    filters: loadOptions.columnFilters
                }
            }),
            providesTags: [TagTypes.ProblemReport]
        }),
        getProblemReport: builder.query({
            query: (id) => `/problem-reports/${id}`,
            keepUnusedDataFor: 0
        }),
        deleteProblemReports: builder.mutation({
            query: (ids) => ({
                url: '/problem-reports',
                method: 'DELETE',
                body: { ids }
            }),
            invalidatesTags: [TagTypes.ProblemReport]
        }),
        getAbuseBlocks: builder.query({
            query: () => '/abuse-blocks',
            providesTags: (result = { data: [] }) => [
                TagTypes.AbuseBlock,
                ...(result.data || []).map(({ _id }) => ({ type: TagTypes.AbuseBlock, _id }))
            ]
        }),
        addAbuseBlock: builder.mutation({
            query: (block) => ({
                url: '/abuse-blocks',
                method: 'POST',
                body: block
            }),
            invalidatesTags: [TagTypes.AbuseBlock]
        }),
        removeAbuseBlock: builder.mutation({
            query: (id) => ({
                url: `/abuse-blocks/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.AbuseBlock]
        }),
        saveEvent: builder.mutation({
            query: (event) => ({
                url: `/events/${event._id || ''}`,
                method: event._id ? 'PUT' : 'POST',
                body: event
            }),
            invalidatesTags: (result, error, arg) => [{ type: TagTypes.Event, _id: arg._id }]
        }),
        getEvent: builder.query({
            query: (eventId) => {
                return {
                    url: `/events/${eventId}`
                };
            },
            providesTags: (_result, _error, arg) => [{ type: TagTypes.Event, _id: arg }]
        }),
        deleteEvent: builder.mutation({
            query: (eventId) => ({
                url: `/events/${eventId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TagTypes.Event]
        }),
        registerAccount: builder.mutation({
            query: (account) => ({
                url: '/account/register',
                method: 'POST',
                body: account
            })
        }),
        preflightRegister: builder.mutation({
            query: (details) => ({
                url: '/account/preflight-register',
                method: 'POST',
                body: details
            })
        }),
        activateAccount: builder.mutation({
            query: (details) => ({
                url: '/account/activate',
                method: 'POST',
                body: details
            })
        }),
        forgotPassword: builder.mutation({
            query: (details) => ({
                url: '/account/password-reset',
                method: 'POST',
                body: details
            })
        }),
        resetPassword: builder.mutation({
            query: (details) => ({
                url: '/account/password-reset-finish',
                method: 'POST',
                body: details
            })
        }),
        linkPatreon: builder.mutation({
            query: (code) => ({
                url: '/account/linkPatreon',
                method: 'POST',
                body: { code }
            })
        }),
        getThronesDbStatus: builder.query({
            query: () => '/thronesdb/status',
            providesTags: [TagTypes.ThronesDbStatus]
        }),
        getThronesDbAuthorizeUrl: builder.mutation({
            query: (state) => ({ url: '/thronesdb/authorize-url', params: { state } })
        }),
        linkThronesDb: builder.mutation({
            query: (code) => ({
                url: '/thronesdb/link',
                method: 'POST',
                body: { code }
            }),
            invalidatesTags: [TagTypes.ThronesDbStatus, TagTypes.ThronesDbDecks]
        }),
        unlinkThronesDb: builder.mutation({
            query: () => ({ url: '/thronesdb/unlink', method: 'POST' }),
            invalidatesTags: [TagTypes.ThronesDbStatus, TagTypes.ThronesDbDecks]
        }),
        getThronesDbDecks: builder.query({
            query: () => '/thronesdb/decks',
            providesTags: [TagTypes.ThronesDbDecks],
            onQueryStarted: refreshThronesDbStatusOnError
        }),
        importThronesDbDecks: builder.mutation({
            query: (deckIds) => ({
                url: '/thronesdb/decks',
                method: 'POST',
                body: { deckIds }
            }),
            invalidatesTags: [TagTypes.ThronesDbDecks, TagTypes.Deck, TagTypes.DeckTags],
            onQueryStarted: refreshThronesDbStatusOnError
        }),
        syncThronesDbDecks: builder.mutation({
            query: () => ({ url: '/thronesdb/sync', method: 'POST' }),
            invalidatesTags: [TagTypes.ThronesDbDecks, TagTypes.Deck, TagTypes.DeckTags],
            onQueryStarted: refreshThronesDbStatusOnError
        }),
        getMonthlyStats: builder.query({
            query: (month) => ({ url: '/stats/monthly', params: { month } }),
            keepUnusedDataFor: 300
        }),
        getWrapped: builder.query({
            query: (year) => `/wrapped/${year}`
        }),
        unsubscribe: builder.mutation({
            query: ({ id, token }) => ({
                url: '/unsubscribe',
                method: 'POST',
                body: { id, token }
            })
        }),
        removeMessage: builder.mutation({
            query: (messageId) => ({
                url: `/messages/${messageId}`,
                method: 'DELETE'
            })
        })
    })
});

export const bannersChanged = () => apiSlice.util.invalidateTags([TagTypes.Banner]);
export const altArtCollectionChanged = () =>
    apiSlice.util.invalidateTags([TagTypes.AltArtCollection]);
export const altArtGrantsChanged = () =>
    apiSlice.util.invalidateTags([TagTypes.AltArt, TagTypes.AltArtGrant]);

export const {
    useGetNewsQuery,
    useGetAllNewsQuery,
    useGetDecksQuery,
    useGetCardsQuery,
    useGetRestrictedListQuery,
    useGetEventsQuery,
    useGetStandaloneDecksQuery,
    useVerifyAuthenticationQuery,
    useLoginAccountMutation,
    useGetPacksQuery,
    useAddDeckMutation,
    useDeleteDeckMutation,
    useGetDeckQuery,
    useSaveDeckMutation,
    useToggleDeckFavouriteMutation,
    useGetDeckTagsQuery,
    useAddDeckTagMutation,
    useRemoveDeckTagMutation,
    useSetDeckTagColourMutation,
    useSaveProfileMutation,
    useUpdateAvatarMutation,
    useUploadBackgroundMutation,
    useRemoveBackgroundMutation,
    useUnlinkPatreonMutation,
    useGetThronesDbStatusQuery,
    useGetThronesDbAuthorizeUrlMutation,
    useLinkThronesDbMutation,
    useUnlinkThronesDbMutation,
    useGetThronesDbDecksQuery,
    useImportThronesDbDecksMutation,
    useSyncThronesDbDecksMutation,
    useGetUserSessionsQuery,
    useRemoveSessionMutation,
    useGetBlockListQuery,
    useAddBlockListEntryMutation,
    useRemoveBlockListEntryMutation,
    useAcceptTermsMutation,
    useGetReportsQuery,
    useResolveReportMutation,
    useSetChatBannedMutation,
    useForceRenameMutation,
    useLogoutAccountMutation,
    useGetUserQuery,
    useGetUserAbuseProfileQuery,
    useSaveUserMutation,
    useRestrictUserMutation,
    useUnrestrictUserMutation,
    useBlockUserClusterMutation,
    useAddNewsMutation,
    useDeleteNewsMutation,
    useSaveNewsMutation,
    useGetBannersQuery,
    useGetAllBannersQuery,
    useAddBannerMutation,
    useSaveBannerMutation,
    useDeleteBannerMutation,
    useUploadBannerImageMutation,
    useGetAltArtsQuery,
    useGetAltArtOptionsQuery,
    useGetAltArtQuery,
    useAddAltArtMutation,
    useSaveAltArtMutation,
    useSetAltArtStatusMutation,
    useDeleteAltArtMutation,
    usePreviewAltArtRecipientsMutation,
    useSendAltArtMutation,
    useGenerateAltArtCodesMutation,
    useGetAltArtGrantsQuery,
    useGetAltArtGrantTotalsQuery,
    useRevokeAltArtGrantMutation,
    useDeleteAltArtCodeMutation,
    useGetAltArtCollectionQuery,
    useRedeemAltArtGrantMutation,
    useRedeemAltArtCodeMutation,
    useSetAltArtInUseMutation,
    useGetBanListQuery,
    useAddBanListEntryMutation,
    useRemoveBanListEntryMutation,
    useGetProblemReportsQuery,
    useGetProblemReportQuery,
    useDeleteProblemReportsMutation,
    useGetAbuseBlocksQuery,
    useAddAbuseBlockMutation,
    useRemoveAbuseBlockMutation,
    useSaveEventMutation,
    useGetEventQuery,
    useDeleteEventMutation,
    useRegisterAccountMutation,
    usePreflightRegisterMutation,
    useActivateAccountMutation,
    useForgotPasswordMutation,
    useResetPasswordMutation,
    useLinkPatreonMutation,
    useRemoveMessageMutation,
    useGetMonthlyStatsQuery,
    useGetWrappedQuery,
    useUnsubscribeMutation,
    useDeleteDecksMutation
} = apiSlice;
