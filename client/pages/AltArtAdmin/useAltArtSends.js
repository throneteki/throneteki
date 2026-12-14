import { useSyncExternalStore } from 'react';
import { toast } from 'react-toastify';
import { failureMessage } from '../../Components/AltArts/altArtFormat';
import { isDevMock } from '../../dev/mockData';
import { isActiveSend, mockAltArtSends } from '../../dev/mockAltArtSends';
import {
    useGetAltArtSendsQuery,
    useRetryAltArtSendEmailsMutation,
    useRetryAltArtSendMutation
} from '../../redux/middleware/api';

// Polling covers a dropped lobby connection
const ActivePollMs = 15 * 1000;
const noMockSends = [];
const subscribeToNothing = () => () => {};

export const useAltArtSends = ({ active = false, keep = [], page = 1, pageSize = 20 }) => {
    const isMock = isDevMock();
    const mockSends = useSyncExternalStore(
        isMock ? mockAltArtSends.subscribe : subscribeToNothing,
        isMock ? mockAltArtSends.getSnapshot : () => noMockSends
    );
    const { data, isLoading } = useGetAltArtSendsQuery(
        active ? { active: true, keep } : { page, pageSize },
        { skip: isMock, pollingInterval: active ? ActivePollMs : 0, skipPollingIfUnfocused: true }
    );
    const [retry, retryState] = useRetryAltArtSendMutation();
    const [retryEmails, retryEmailsState] = useRetryAltArtSendEmailsMutation();
    const withToast = (action, done) => async (id) => {
        try {
            await action(id);
            toast.success(done);
        } catch (err) {
            toast.error(failureMessage('retry', err));
        }
    };

    if (isMock) {
        const shown = active
            ? mockSends.filter((send) => isActiveSend(send) || keep.includes(send._id))
            : mockSends.slice((page - 1) * pageSize, page * pageSize);

        return {
            sends: shown,
            total: mockSends.length,
            isLoading: false,
            onRetry: withToast(async (id) => mockAltArtSends.retry(id), 'Send restarted'),
            onRetryEmails: withToast(
                async (id) => mockAltArtSends.retryEmails(id),
                'Failed emails queued again'
            ),
            pendingFor: () => undefined
        };
    }

    return {
        sends: data?.sends ?? [],
        total: data?.total ?? 0,
        isLoading,
        onRetry: withToast((id) => retry(id).unwrap(), 'Send restarted'),
        onRetryEmails: withToast((id) => retryEmails(id).unwrap(), 'Failed emails queued again'),
        pendingFor: (send) => {
            if (retryState.isLoading && retryState.originalArgs === send._id) {
                return 'send';
            }

            return retryEmailsState.isLoading && retryEmailsState.originalArgs === send._id
                ? 'emails'
                : undefined;
        }
    };
};
