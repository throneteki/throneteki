import React from 'react';

import TypeaheadLookup from './TypeaheadLookup';

const CardNameLookup = ({ cards, onValueSelected, compact }) => {
    let cardNames = [...new Set(Object.values(cards).map((card) => card.name))].sort((a, b) =>
        a.localeCompare(b)
    );

    return (
        <TypeaheadLookup
            values={cardNames}
            onValueSelected={onValueSelected}
            compact={compact}
            width='192px'
            placeholder='Type a card name'
        />
    );
};

export default CardNameLookup;
