import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
    captureCards,
    drawHoldRemaining,
    playPendingFlip,
    sequenceStep,
    wasOnBoard
} from '../../flip';

export const stepForArrivals = sequenceStep;

const dealtKey = 'dealtHand';
const keptDealt = 200;

export const dealtCards = (storage) => {
    const read = () => {
        try {
            return JSON.parse(storage?.getItem(dealtKey) ?? '[]');
        } catch {
            return [];
        }
    };
    let dealt = new Set(read());
    return {
        has: (uuid) => dealt.has(uuid),
        add: (uuids) => {
            const fresh = uuids.filter((uuid) => !dealt.has(uuid));
            if (fresh.length === 0) {
                return;
            }
            dealt = new Set([...dealt, ...fresh].slice(-keptDealt));
            try {
                storage?.setItem(dealtKey, JSON.stringify([...dealt]));
            } catch {
                // Storage can be full or refused; the hand is then only remembered until the page reloads
            }
        }
    };
};

export const handToDeal = (cards, dealt) =>
    cards.map((card) => card.uuid).filter((uuid) => !dealt.has(uuid));

const sessionStore = () => {
    try {
        return window.sessionStorage;
    } catch {
        return undefined;
    }
};

// Kept for the tab's session, so a hand that mounts again (its tray, a new layout, or a reload during setup) does
// not deal its cards again
const shown = dealtCards(sessionStore());

export const arrivalsToStage = ({ previous, cards, queued, redeal, enabled, isOnBoard }) => {
    if (!enabled) {
        return {};
    }

    const current = new Set(cards.map((card) => card.uuid));
    const draws = cards
        .filter((card) => !previous.has(card.uuid) && !isOnBoard(card.uuid))
        .map((card) => card.uuid);

    if (redeal && draws.length > 0 && [...previous].some((uuid) => !current.has(uuid))) {
        return { replace: cards.map((card) => card.uuid) };
    }
    if (draws.length >= 2 || (draws.length > 0 && queued > 0)) {
        return { add: draws };
    }
    return {};
};

export const useStagedArrivals = (cards, enabled, redeal = false) => {
    const seen = useRef(null);
    const queue = useRef([]);
    const timer = useRef(null);
    const started = useRef(false);
    const total = useRef(0);
    const [tick, setTick] = useState(0);

    const uuids = new Set(cards.map((card) => card.uuid));
    if (seen.current === null) {
        seen.current = uuids;
        if (redeal && enabled) {
            queue.current = handToDeal(cards, shown);
            total.current = queue.current.length;
        }
    } else {
        const staging = arrivalsToStage({
            previous: seen.current,
            cards,
            queued: queue.current.length,
            redeal,
            enabled,
            isOnBoard: wasOnBoard
        });
        seen.current = uuids;
        if (staging.replace) {
            queue.current = [...staging.replace];
            total.current = queue.current.length;
            started.current = false;
        } else if (staging.add) {
            queue.current.push(...staging.add);
            total.current = queue.current.length;
        }
    }
    queue.current = queue.current.filter((uuid) => uuids.has(uuid));

    useEffect(() => {
        if (queue.current.length === 0) {
            started.current = false;
            return;
        }
        if (timer.current) {
            return;
        }

        const delay = started.current ? stepForArrivals(total.current) : drawHoldRemaining();
        started.current = true;
        const release = () => {
            timer.current = null;
            if (queue.current.length === 0) {
                return;
            }
            const wait = drawHoldRemaining();
            if (wait > 0) {
                timer.current = setTimeout(release, wait);
                return;
            }
            captureCards();
            queue.current = queue.current.slice(1);
            setTick((value) => value + 1);
        };
        timer.current = setTimeout(release, delay);
    });

    useEffect(
        () => () => {
            clearTimeout(timer.current);
            timer.current = null;
        },
        []
    );

    useLayoutEffect(() => {
        if (tick > 0) {
            playPendingFlip();
        }
    }, [tick]);

    const hidden = new Set(queue.current);
    const showing = cards.filter((card) => !hidden.has(card.uuid));

    useEffect(() => {
        shown.add(showing.map((card) => card.uuid));
    });

    return showing.length === cards.length ? cards : showing;
};
