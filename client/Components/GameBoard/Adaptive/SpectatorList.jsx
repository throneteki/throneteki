import React, { useState } from 'react';
import classNames from 'classnames';
import Button from '../../Site/Button';
import Dialog from '../../Site/Dialog';
import Field from '../../Site/Field';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash, faSearch, faUsers } from '@fortawesome/free-solid-svg-icons';
import { faFlag } from '@fortawesome/free-regular-svg-icons';
import { useSelector } from 'react-redux';
import { touchCloseButton } from '../touchCloseButton';

export const searchFrom = 10;

export const spectatorPreview = (spectators) => {
    const names = spectators.map((spectator) => spectator.name);
    if (names.length === 0) {
        return 'No one is watching';
    }
    if (names.length <= 2) {
        return names.join(' and ');
    }
    return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
};

export const findSpectators = (spectators, search) => {
    const wanted = search.trim().toLowerCase();
    return wanted
        ? spectators.filter((spectator) => spectator.name?.toLowerCase().includes(wanted))
        : spectators;
};

export const SpectatorList = ({ spectators, fill = false, heading = true, onReport }) => {
    const username = useSelector((state) => state.auth.user?.username);
    const [search, setSearch] = useState('');
    const shown = findSpectators(spectators, search);
    return (
        <div
            className={classNames('flex min-w-40 flex-col gap-1.5 text-sm', {
                'min-h-0 flex-1': fill
            })}
        >
            {heading && (
                <div className='flex items-center gap-2 font-display font-semibold text-gold'>
                    <FontAwesomeIcon icon={faUsers} className='w-4' />
                    {`Spectators (${spectators.length})`}
                </div>
            )}
            {spectators.length >= searchFrom && (
                <Field
                    aria-label='Find a spectator'
                    placeholder='Find a spectator'
                    type='search'
                    value={search}
                    onValueChange={setSearch}
                    startContent={<FontAwesomeIcon icon={faSearch} className='text-ink-faint' />}
                />
            )}
            {spectators.length === 0 ? (
                <span className='text-ink-dim'>No one is watching</span>
            ) : shown.length === 0 ? (
                <span className='text-ink-dim'>No spectator by that name</span>
            ) : (
                <ul
                    className={classNames(
                        'flex flex-col gap-0.5 overflow-y-auto',
                        fill ? 'min-h-0 flex-1' : 'max-h-60'
                    )}
                >
                    {shown.map((spectator) => (
                        <li
                            key={spectator.id ?? spectator.name}
                            className='flex shrink-0 items-center gap-1 py-0.5 text-ink'
                        >
                            <span className='min-w-0 flex-1 truncate'>{spectator.name}</span>
                            {onReport && username && spectator.name !== username && (
                                <Button
                                    isIconOnly
                                    size='sm'
                                    variant='ghost'
                                    aria-label={`Report ${spectator.name}`}
                                    title={`Report ${spectator.name}`}
                                    className='size-6 min-w-6 text-ink-faint hover:text-ink'
                                    onPress={() => onReport(spectator.name)}
                                >
                                    <FontAwesomeIcon icon={faFlag} />
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export const SpectatorSheet = ({
    isOpen,
    onOpenChange,
    spectators,
    muted,
    onToggleMute,
    onReport
}) => (
    <Dialog
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title={`Spectators (${spectators.length})`}
        size='sm'
        className='max-h-[75dvh] sm:max-h-[70vh]'
        bodyClassName='flex min-h-0 flex-col gap-3 pb-4'
        closeClassName={touchCloseButton}
    >
        {onToggleMute && (
            <div>
                <Button
                    size='sm'
                    variant='tertiary'
                    title={muted ? 'Spectators cannot chat' : 'Spectators can chat'}
                    onPress={onToggleMute}
                >
                    <FontAwesomeIcon icon={muted ? faEyeSlash : faEye} />
                    {muted ? 'Un-mute' : 'Mute'}
                </Button>
            </div>
        )}
        <SpectatorList spectators={spectators} fill heading={false} onReport={onReport} />
    </Dialog>
);
