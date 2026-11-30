import { useEffect, useState } from 'react';
import { serverNow } from '../../clockSync';

// Often enough that clocks on different screens change together
export const tickMs = 200;

// The server's time now, kept up to date while ticking
const useNow = (ticking) => {
    const [now, setNow] = useState(serverNow);
    useEffect(() => {
        if (!ticking) {
            return;
        }
        setNow(serverNow());
        const timer = setInterval(() => setNow(serverNow()), tickMs);
        return () => clearInterval(timer);
    }, [ticking]);
    return now;
};

export default useNow;
