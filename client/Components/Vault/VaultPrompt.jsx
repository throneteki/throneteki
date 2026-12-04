import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import RedeemDialog from './RedeemDialog';
import { useVault } from './useVault';
import { useModalState } from '../../useModalState';

const DismissedKey = 'vaultDismissed';

const readDismissed = () => {
    try {
        return new Set(JSON.parse(sessionStorage.getItem(DismissedKey) || '[]'));
    } catch {
        return new Set();
    }
};

const writeDismissed = (ids) => {
    try {
        sessionStorage.setItem(DismissedKey, JSON.stringify([...ids]));
    } catch {
        // Without storage the prompt can come back on the next page load, which is harmless
    }
};

// Offers waiting alt arts once per session, and again when a new one arrives. Never during a
// game: the badge on the avatar is enough there.
const VaultPrompt = () => {
    const { pending, username } = useVault();
    const inGame = useSelector((state) => !!state.lobby.currentGame?.started);
    const [dismissed, setDismissed] = useState(readDismissed);
    const [isOpen, setIsOpen] = useState(false);
    const freshCount = pending.filter((grant) => !dismissed.has(grant._id)).length;
    const { key } = useModalState(isOpen, isOpen);

    useEffect(() => {
        if (freshCount > 0 && !inGame) {
            setIsOpen(true);
        }
    }, [freshCount, inGame]);

    if (inGame || !username) {
        return null;
    }

    const later = () => {
        const next = new Set([...dismissed, ...pending.map((grant) => grant._id)]);
        writeDismissed(next);
        setDismissed(next);
        setIsOpen(false);
    };

    return (
        <RedeemDialog
            key={key}
            isOpen={isOpen}
            mode='pending'
            pending={pending}
            username={username}
            onLater={later}
            onClose={() => setIsOpen(false)}
        />
    );
};

export default VaultPrompt;
