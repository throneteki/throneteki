import React from 'react';
import classNames from 'classnames';

const VaultBadge = ({ count, className }) =>
    count > 0 ? (
        <span
            aria-label={`${count} alt ${count === 1 ? 'art' : 'arts'} to redeem`}
            className={classNames(
                'inline-flex min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-xs font-semibold leading-4.5 text-accent-foreground tabular-nums',
                className
            )}
        >
            {count}
        </span>
    ) : null;

export default VaultBadge;
