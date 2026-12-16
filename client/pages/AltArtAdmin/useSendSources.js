import { useMemo } from 'react';
import { createMockSendableArts, isDevMock } from '../../dev/mockData';
import {
    useGenerateAltArtCodesMutation,
    useGetAltArtOptionsQuery,
    useGetAltArtQuery,
    usePreviewAltArtRecipientsMutation,
    useSendAltArtMutation
} from '../../redux/middleware/api';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const useServerSources = (artId, skip) => {
    const { data: sendable = [], isLoading: isLoadingArts } = useGetAltArtOptionsQuery('active', {
        skip
    });
    const { currentData: preview } = useGetAltArtQuery(artId, { skip: skip || !artId });
    const [lookup] = usePreviewAltArtRecipientsMutation();
    const [send, { isLoading: isSending }] = useSendAltArtMutation();
    const [generate, { isLoading: isGenerating }] = useGenerateAltArtCodesMutation();

    return {
        sendable,
        isLoadingArts,
        preview,
        isSending,
        isGenerating,
        lookup: (usernames) => lookup({ id: artId, usernames }).unwrap(),
        send: (body) => send({ id: artId, ...body }).unwrap(),
        generate: (body) => generate({ id: artId, ...body }).unwrap()
    };
};

// Typed names ending in 0 stand for unverified accounts
const useMockSources = (artId) => {
    const sendable = useMemo(() => createMockSendableArts(), []);
    const preview = sendable.find((art) => art._id === artId);

    return {
        sendable,
        isLoadingArts: false,
        preview,
        isSending: false,
        isGenerating: false,
        lookup: async (usernames) => {
            await delay(400);
            const accounts = usernames.filter((name) => /^player\d+$/i.test(name));
            const unverified = accounts.filter((name) => name.endsWith('0'));

            return {
                found: accounts
                    .filter((name) => !unverified.includes(name))
                    .map((username) => ({ userId: username, username, verified: true })),
                unverified,
                disabled: [],
                notFound: usernames.filter((name) => !accounts.includes(name)),
                alreadyHave: []
            };
        },
        send: async ({ usernames }) => {
            await delay(300);
            return { sent: usernames.length };
        },
        generate: async ({ count }) => {
            await delay(300);
            return {
                codes: Array.from(
                    { length: count },
                    (_, index) => `MOCK0-CODE0-${String(index).padStart(5, '0')}-AAAAA`
                )
            };
        }
    };
};

export const useSendSources = (artId) => {
    const isMock = isDevMock();
    const server = useServerSources(artId, isMock);
    const mock = useMockSources(artId);

    return isMock ? mock : server;
};
