import React from 'react';
import SquishableCardPanel from '../SquishableCardPanel';

const ShadowsZone = ({ cards, onCardClick, droppable }) => (
    <div className='flex items-stretch'>
        {droppable(
            'shadows',
            <SquishableCardPanel
                cards={cards}
                maxCards={Math.max(1, Math.min(cards.length, 1.5))}
                onCardClick={onCardClick}
                source='shadows'
                title='Shadows'
            />
        )}
    </div>
);

export default ShadowsZone;
