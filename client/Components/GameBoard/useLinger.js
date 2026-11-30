import { useEffect, useState } from 'react';

export const useLinger = (value, milliseconds) => {
    const [lingering, setLingering] = useState(value);

    useEffect(() => {
        if (value) {
            setLingering(true);
            return;
        }

        const timer = setTimeout(() => setLingering(false), milliseconds);
        return () => clearTimeout(timer);
    }, [value, milliseconds]);

    return value || lingering;
};
