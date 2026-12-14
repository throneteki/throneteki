import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';

import SendRow from './SendRow';
import { useAltArtSends } from './useAltArtSends';

const Reveal = {
    initial: { opacity: 0, height: 0 },
    animate: { opacity: 1, height: 'auto' },
    exit: { opacity: 0, height: 0 },
    transition: { duration: 0.25, ease: 'easeOut' }
};

// A send stays here until the page is left, even once done. One started on this visit always
// shows, as a small send can finish before Tracking loads.
const ActiveSends = ({ startedSendIds = [] }) => {
    const [shown, setShown] = useState([]);
    const keep = useMemo(
        () => [...new Set([...startedSendIds, ...shown])],
        [startedSendIds, shown]
    );
    const { sends, onRetry, onRetryEmails, pendingFor } = useAltArtSends({ active: true, keep });

    useEffect(() => {
        const fresh = sends.map((send) => send._id).filter((id) => !shown.includes(id));
        if (fresh.length > 0) {
            setShown((current) => [...current, ...fresh]);
        }
    }, [sends, shown]);

    return (
        <MotionConfig reducedMotion='user'>
            <AnimatePresence initial={false}>
                {sends.length > 0 && (
                    <motion.section key='sends' {...Reveal} className='overflow-hidden'>
                        <h3 className='mb-2 text-sm text-ink-dim'>Sends to accounts</h3>
                        <ul className='flex flex-col'>
                            <AnimatePresence initial={false}>
                                {sends.map((send) => (
                                    <motion.li key={send._id} {...Reveal}>
                                        <div className='pb-2'>
                                            <SendRow
                                                send={send}
                                                pending={pendingFor(send)}
                                                onRetry={onRetry}
                                                onRetryEmails={onRetryEmails}
                                            />
                                        </div>
                                    </motion.li>
                                ))}
                            </AnimatePresence>
                        </ul>
                    </motion.section>
                )}
            </AnimatePresence>
        </MotionConfig>
    );
};

export default ActiveSends;
