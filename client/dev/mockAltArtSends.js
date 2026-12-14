import { sendPhase } from '../Components/AltArts/altArtFormat';
import { advanceMockSend, createMockSend, createMockSendHistory } from './mockData';

const TickMs = 1000;

let sends;
let timer;
const listeners = new Set();

const update = (next) => {
    sends = next;
    for (const listener of listeners) {
        listener();
    }
};

export const mockAltArtSends = {
    subscribe(listener) {
        listeners.add(listener);
        timer ??= setInterval(
            () => update(mockAltArtSends.getSnapshot().map((send) => advanceMockSend(send, 1))),
            TickMs
        );

        return () => {
            listeners.delete(listener);
            if (listeners.size === 0) {
                clearInterval(timer);
                timer = undefined;
            }
        };
    },
    getSnapshot() {
        sends ??= createMockSendHistory();
        return sends;
    },
    start(count, message) {
        const send = createMockSend(`mock-send-${Date.now()}`, count, message);
        update([send, ...mockAltArtSends.getSnapshot()]);
        return send;
    },
    retry(id) {
        update(
            mockAltArtSends
                .getSnapshot()
                .map((send) =>
                    send._id === id ? { ...send, status: 'running', error: null } : send
                )
        );
    },
    retryEmails(id) {
        update(
            mockAltArtSends
                .getSnapshot()
                .map((send) => (send._id === id ? { ...send, emailsFailed: 0 } : send))
        );
    }
};

export const isActiveSend = (send) => sendPhase(send) !== 'done';
