import React from 'react';
import classNames from 'classnames';

import AltCard from '../GameBoard/AltCard';
import { cardImageSrc } from '../../cardImageSrc';

const CardHoverPreview = ({ card }) => {
    return (
        <div className={classNames('hover-card', { horizontal: card.type === 'plot' })}>
            <img className='hover-image' src={cardImageSrc(card.code)} />
            <AltCard card={card} />
        </div>
    );
};

export default CardHoverPreview;
