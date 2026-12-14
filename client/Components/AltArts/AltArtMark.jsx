import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar } from '@fortawesome/free-solid-svg-icons';

// Marks the hover preview of a card shown in alternate art
const AltArtMark = () => (
    <span
        role='img'
        aria-label='Alternate art'
        title='Alternate art'
        className='absolute right-[6%] top-[4%] flex size-7 items-center justify-center rounded-full bg-panel/90 text-base text-gold shadow-md ring-1 ring-gold-line'
    >
        {/* The star's points sit low in its box, so it is lifted to look centred */}
        <FontAwesomeIcon icon={faStar} className='block -translate-y-[0.06em]' />
    </span>
);

export default AltArtMark;
