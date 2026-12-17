import React from 'react';
import classNames from 'classnames';

const AltArtBadge = ({ count, isInverted, className }) =>
    count > 0 ? (
        <span
            aria-label={`${count} alt ${count === 1 ? 'art' : 'arts'} to redeem`}
            className={classNames(
                'inline-flex min-w-4.5 items-center justify-center rounded-full px-1 text-xs font-semibold leading-4.5 tabular-nums',
                isInverted
                    ? 'bg-accent-foreground text-accent'
                    : 'bg-accent text-accent-foreground',
                className
            )}
        >
            {count}
        </span>
    ) : null;

export default AltArtBadge;
