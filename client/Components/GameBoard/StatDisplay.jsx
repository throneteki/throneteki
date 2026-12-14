import React from 'react';
import Button from '../Site/Button';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

import { Constants } from '../../constants';
import { faMinus, faPlus } from '@fortawesome/free-solid-svg-icons';

const StatDisplay = ({
    showControls = true,
    statCode,
    statName,
    statValue,
    onMinusClick,
    onPlusClick,
    compact = false,
    size
}) => {
    const changeButton = (label, icon, onPress) => (
        <Button
            isIconOnly
            title={`${label} ${statName}`}
            variant='tertiary'
            size='sm'
            className='h-5 w-5 min-w-5 shrink-0 rounded-full border border-edge bg-quiet text-[--spacing(2.5)] text-ink data-[hovered=true]:bg-quiet-hover'
            onPress={onPress}
        >
            <FontAwesomeIcon icon={icon} />
        </Button>
    );
    return (
        <div
            className={classNames(
                statName,
                'relative flex items-center justify-center',
                compact ? 'min-w-8' : 'min-w-12',
                { 'px-2': showControls }
            )}
        >
            {showControls && changeButton('Reduce', faMinus, onMinusClick)}
            <div
                data-theme='dark'
                className='pointer-events-none relative mx-1'
                style={{ '--stat-size': `calc(var(--spacing) * ${size ?? (compact ? 6 : 8)})` }}
            >
                <img
                    className='size-(--stat-size)'
                    src={Constants.StatIconImagePaths[statCode]}
                    alt=''
                />
                <div className='absolute inset-0 flex justify-center items-center'>
                    {/* No text-shadow: on iPad, Safari casts it from the outline as a wide black blob */}
                    <p className='stat-value font-medium text-ink text-[calc(var(--stat-size)*0.533)] text-center select-none text-stroke-sm leading-[initial]'>
                        {statValue}
                    </p>
                </div>
            </div>
            {showControls && changeButton('Raise', faPlus, onPlusClick)}
        </div>
    );
};

export default StatDisplay;
