import React from 'react';

import TypeaheadLookup from './TypeaheadLookup';

const SelectFromValuesLookup = (props) => {
    const longest = Math.max(1, ...props.selectableValues.map((value) => value.length));
    return (
        <TypeaheadLookup
            values={props.selectableValues}
            onValueSelected={props.onValueSelected}
            compact={props.compact}
            width={`calc(${longest}ch + var(--spacing) * 14)`}
            placeholder={props.compact ? 'X' : 'Choose a value'}
        />
    );
};

export default SelectFromValuesLookup;
