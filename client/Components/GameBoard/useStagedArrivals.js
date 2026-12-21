import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
    captureCards,
    drawHoldRemaining,
    playPendingFlip,
    sequenceStep,
    wasOnBoard
} from '../../flip';

export const stepForArrivals = sequenceStep;

const queues = new Set();

export const stageQueue = (queue) => {
    queues.add(queue);
    return () => queues.delete(queue);
};

// Shared, so a hand that mounts again (its tray, or a new layout) does not deal its cards again
const shown = new Set();

export const stagedWaiting = () => [...queues].some((queue) => queue.current.length > 0);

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
            queue.current = cards.map((card) => card.uuid).filter((uuid) => !shown.has(uuid));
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

    useEffect(() => {
        const unstage = stageQueue(queue);
        return () => {
            unstage();
            clearTimeout(timer.current);
            timer.current = null;
        };
    }, []);

    useLayoutEffect(() => {
        if (tick > 0) {
            playPendingFlip();
        }
    }, [tick]);

    const hidden = new Set(queue.current);
    const showing = cards.filter((card) => !hidden.has(card.uuid));
    showing.forEach((card) => shown.add(card.uuid));
    return showing.length === cards.length ? cards : showing;
};
