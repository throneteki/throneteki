import React from 'react';
import { AnimatePresence, motion, useIsPresent } from 'framer-motion';

const revealTime = 0.3;

// A leaving part keeps its cards on the board while it shrinks away; data-leaving tells card flights they have gone
const Revealed = ({ className, children }) => {
    const present = useIsPresent();
    return (
        <motion.div
            className={className}
            data-leaving={present ? undefined : ''}
            initial={{ width: 0, opacity: 0, overflow: 'hidden' }}
            animate={{
                width: 'auto',
                opacity: 1,
                transitionEnd: { overflow: 'visible' }
            }}
            exit={{ width: 0, opacity: 0, overflow: 'hidden' }}
            transition={{ duration: revealTime, ease: 'easeInOut' }}
        >
            {children}
        </motion.div>
    );
};

const Reveal = ({ show, className, children }) => (
    <AnimatePresence initial={false}>
        {show && (
            <Revealed key='reveal' className={className}>
                {children}
            </Revealed>
        )}
    </AnimatePresence>
);

export default Reveal;
