import { useState } from 'react';

// A dialog driven by a value (the item being deleted, say) has to stay mounted, showing that value,
// while it animates closed after the value is cleared. key changes each time it opens, so a dialog
// keyed by it starts each opening afresh.
export const useModalState = (value, isOpen = !!value) => {
    const [kept, setKept] = useState({ value, isOpen, key: 0 });

    if (isOpen !== kept.isOpen || (isOpen && value !== kept.value)) {
        setKept({
            value: isOpen ? value : kept.value,
            isOpen,
            key: isOpen ? kept.key + 1 : kept.key
        });
    }

    return { isOpen, value: isOpen ? value : kept.value, key: kept.key };
};
