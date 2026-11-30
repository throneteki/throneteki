import React, { useEffect, useState } from 'react';
import screenfull from 'screenfull';
import Button from './Button';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faDownLeftAndUpRightToCenter,
    faUpRightAndDownLeftFromCenter
} from '@fortawesome/free-solid-svg-icons';

const useFullscreen = () => {
    const [full, setFull] = useState(() => screenfull.isEnabled && screenfull.isFullscreen);
    useEffect(() => {
        if (!screenfull.isEnabled) {
            return;
        }
        const onChange = () => setFull(screenfull.isFullscreen);
        screenfull.on('change', onChange);
        return () => screenfull.off('change', onChange);
    }, []);
    return full;
};

const FullscreenButton = ({ className, iconClassName }) => {
    const full = useFullscreen();
    if (!screenfull.isEnabled) {
        return null;
    }
    return (
        <Button
            isIconOnly
            size='sm'
            variant='ghost'
            className={className}
            title={full ? 'Leave full screen' : 'Full screen'}
            onPress={() => screenfull.toggle().catch(() => {})}
        >
            <FontAwesomeIcon
                icon={full ? faDownLeftAndUpRightToCenter : faUpRightAndDownLeftFromCenter}
                className={iconClassName}
            />
        </Button>
    );
};

export default FullscreenButton;
