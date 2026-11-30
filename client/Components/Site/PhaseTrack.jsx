import React from 'react';
import { ActionWindows } from '../../constants';

const phases = [];
for (const window of ActionWindows) {
    const phase = phases.find((p) => p.label === window.phase);
    if (phase) {
        phase.windows.push(window.name);
    } else {
        phases.push({ label: window.phase, windows: [window.name] });
    }
}

const windowLabels = Object.fromEntries(ActionWindows.map((w) => [w.name, w.label]));

const PhaseTrack = ({ idPrefix = 'window', value, onChange, isDisabled }) => (
    <div className='relative grid grid-cols-[1fr] min-[821px]:grid-cols-7 min-[821px]:pt-1.5 min-[821px]:before:absolute min-[821px]:before:inset-x-[4%] min-[821px]:before:top-11.5 min-[821px]:before:h-px min-[821px]:before:bg-gold-line'>
        {phases.map((phase) => {
            const single = phase.windows.length === 1;

            return (
                <div
                    key={phase.label}
                    className='grid grid-cols-[6.5rem_minmax(0,1fr)] content-start items-start gap-x-3 gap-y-2 border-t border-gold-hair py-2.5 last:border-b min-[821px]:grid-cols-1 min-[821px]:justify-items-center min-[821px]:gap-2.5 min-[821px]:border-0 min-[821px]:py-0 min-[821px]:text-center min-[821px]:last:border-b-0'
                >
                    <h4 className='font-display text-sm font-semibold text-ink-dim min-[821px]:h-5.5'>
                        {phase.label}
                    </h4>
                    <div className='grid gap-2.5 min-[821px]:justify-items-center min-[821px]:gap-3'>
                        {phase.windows.map((name) => (
                            <label
                                key={name}
                                className='flex cursor-pointer items-center gap-3 text-sm text-ink-faint has-checked:text-ink has-disabled:cursor-default has-disabled:opacity-60 min-[821px]:max-w-30 min-[821px]:flex-col min-[821px]:gap-1.5 min-[821px]:text-xs'
                            >
                                <input
                                    id={`${idPrefix}-${name}`}
                                    type='checkbox'
                                    className='relative z-1 m-0 h-4 w-4 flex-none rotate-45 cursor-pointer appearance-none border border-gold bg-panel transition-[background] duration-150 ease-smooth checked:bg-accent checked:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_30%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-gold motion-reduce:transition-none'
                                    aria-label={single ? windowLabels[name] : undefined}
                                    checked={!!value[name]}
                                    disabled={isDisabled}
                                    onChange={(event) => onChange(name, event.target.checked)}
                                />
                                {!single && <span>{windowLabels[name]}</span>}
                            </label>
                        ))}
                    </div>
                </div>
            );
        })}
    </div>
);

export default PhaseTrack;
