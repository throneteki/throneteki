import React from 'react';
import classNames from 'classnames';

const FilterChips = ({ label, options, value, onChange, className }) => (
    <div role='group' aria-label={label} className={classNames('flex gap-1.5', className)}>
        {options.map((option) => (
            <button
                key={option.id}
                type='button'
                aria-pressed={value === option.id}
                onClick={() => onChange(option.id)}
                className={classNames(
                    'shrink-0 rounded border px-3 py-1 text-sm whitespace-nowrap transition-colors',
                    value === option.id
                        ? 'border-gold bg-quiet text-ink'
                        : 'border-gold-hair text-ink-dim hover:bg-quiet'
                )}
            >
                {option.label}
            </button>
        ))}
    </div>
);

export default FilterChips;
