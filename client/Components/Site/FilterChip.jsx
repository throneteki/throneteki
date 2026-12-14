import React from 'react';
import classNames from 'classnames';

const FilterChip = ({ label, isOn, onToggle }) => (
    <button
        type='button'
        aria-pressed={isOn}
        onClick={onToggle}
        className={classNames(
            'rounded-full border px-3 py-0.5 text-sm transition-colors duration-150',
            isOn
                ? 'border-gold-line bg-gold/10 text-ink'
                : 'border-edge text-ink-faint hover:text-ink-dim'
        )}
    >
        {label}
    </button>
);

// An empty value means no filter, so every chip shows as on; the first chip pressed then filters to
// that one alone, and turning the last one off clears the filter.
export const FilterChipGroup = ({ label, options, value, onChange }) => {
    const shown = value.length > 0 ? value : options.map((option) => option.value);

    const toggle = (optionValue) => {
        const next = value.includes(optionValue)
            ? value.filter((item) => item !== optionValue)
            : [...value, optionValue];

        onChange(next.length === options.length ? [] : next);
    };

    return (
        <div role='group' aria-label={label} className='flex flex-wrap items-center gap-1.5'>
            {options.map((option) => (
                <FilterChip
                    key={option.value}
                    label={option.label}
                    isOn={shown.includes(option.value)}
                    onToggle={() => toggle(option.value)}
                />
            ))}
        </div>
    );
};

export default FilterChip;
