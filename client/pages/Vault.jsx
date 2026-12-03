import React, { useMemo, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { toast } from 'react-toastify';

import Page from './Page';
import Frame from '../Components/Site/Frame';
import Dialog from '../Components/Site/Dialog';
import Field from '../Components/Site/Field';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import Notice from '../Components/Site/Notice';
import PendingButton from '../Components/Site/PendingButton';
import RedeemDialog from '../Components/Vault/RedeemDialog';
import VaultBadge from '../Components/Vault/VaultBadge';
import { altArtImageSrc, useVault } from '../Components/Vault/useVault';
import { errorMessage, isLandscape } from '../Components/Vault/vaultFormat';
import { cardImageSrc } from '../cardImageSrc';
import { Constants } from '../constants';
import { useSetAltArtInUseMutation } from '../redux/middleware/api';

// Owned arts grouped by card, in card code order (the order cards are printed in)
const groupByCard = (owned) => {
    const groups = new Map();
    for (const art of owned) {
        if (!groups.has(art.cardCode)) {
            groups.set(art.cardCode, {
                cardCode: art.cardCode,
                cardName: art.cardName,
                cardType: art.cardType,
                faction: art.faction,
                arts: []
            });
        }

        groups.get(art.cardCode).arts.push(art);
    }

    return [...groups.values()].sort((a, b) =>
        a.cardCode.localeCompare(b.cardCode, undefined, { numeric: true })
    );
};

const FactionFilters = [
    { id: '', label: 'All factions' },
    ...Object.values(Constants.Factions).map((faction) => ({
        id: faction.value,
        label: faction.name.replace(/^House /, '')
    })),
    { id: 'neutral', label: 'Neutral' }
];

const Tile = ({ group, onOpen }) => {
    const inUse = group.arts.find((art) => art.inUse);
    const landscape = isLandscape(group.cardType);

    return (
        <li className={landscape ? 'col-span-2' : undefined}>
            <button
                type='button'
                onClick={onOpen}
                className='group flex w-full flex-col gap-1.5 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gold'
            >
                <span className='relative block'>
                    <img
                        src={inUse ? altArtImageSrc(inUse.publicId) : cardImageSrc(group.cardCode)}
                        alt=''
                        loading='lazy'
                        className={classNames(
                            'w-full rounded-md border object-cover transition-transform duration-150 group-hover:-translate-y-0.5 motion-reduce:transition-none',
                            landscape ? 'aspect-419/304' : 'aspect-304/419',
                            inUse ? 'border-gold-line' : 'border-gold-hair opacity-80'
                        )}
                    />
                    {group.arts.length > 1 && (
                        <span className='absolute right-1.5 top-1.5 rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground tabular-nums'>
                            {group.arts.length}
                        </span>
                    )}
                </span>
                <span className='truncate text-sm text-ink'>{group.cardName}</span>
                <span className='-mt-1.5 truncate text-xs text-ink-faint'>
                    {inUse ? inUse.occasion : 'Original in use'}
                </span>
            </button>
        </li>
    );
};

const Picker = ({ group, username, onClose }) => {
    const [setInUse, { isLoading }] = useSetAltArtInUseMutation();
    const inUseId = group.arts.find((art) => art.inUse)?._id ?? null;
    const [choice, setChoice] = useState(inUseId);
    const landscape = isLandscape(group.cardType);

    const save = async () => {
        try {
            await setInUse({ username, cardCode: group.cardCode, grantId: choice }).unwrap();
            toast.success('Saved. It applies from your next game.');
            onClose();
        } catch (err) {
            toast.error(errorMessage(err, 'The art could not be changed'));
        }
    };

    const options = [
        { id: null, label: 'Original', src: cardImageSrc(group.cardCode) },
        ...group.arts.map((art) => ({
            id: art._id,
            label: art.occasion,
            detail: art.description,
            src: altArtImageSrc(art.publicId)
        }))
    ];

    return (
        <Dialog
            isOpen
            size='lg'
            onOpenChange={(open) => !open && !isLoading && onClose()}
            title={group.cardName}
            footer={
                <div className='flex w-full justify-end gap-2'>
                    <Button variant='tertiary' isDisabled={isLoading} onPress={onClose}>
                        Cancel
                    </Button>
                    <PendingButton
                        variant='primary'
                        isDisabled={choice === inUseId}
                        isPending={isLoading}
                        onPress={save}
                    >
                        Save
                    </PendingButton>
                </div>
            }
        >
            <p className='text-sm text-ink-dim'>Choose the art your copies of this card show.</p>
            <ul
                role='radiogroup'
                aria-label={`Art for ${group.cardName}`}
                className={classNames(
                    'mt-3 grid gap-4',
                    landscape ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
                )}
            >
                {options.map((option) => {
                    const selected = choice === option.id;

                    return (
                        <li key={option.id ?? 'original'}>
                            <button
                                type='button'
                                role='radio'
                                aria-checked={selected}
                                disabled={isLoading}
                                onClick={() => setChoice(option.id)}
                                className='flex w-full flex-col gap-1.5 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gold'
                            >
                                <img
                                    src={option.src}
                                    alt=''
                                    className={classNames(
                                        'w-full rounded-md object-cover ring-offset-2 ring-offset-overlay',
                                        landscape ? 'aspect-419/304' : 'aspect-304/419',
                                        selected
                                            ? 'ring-2 ring-selected'
                                            : 'opacity-85 hover:opacity-100'
                                    )}
                                />
                                <span className='text-sm text-ink'>
                                    {option.label}
                                    {option.id === inUseId && (
                                        <span className='text-gold'> · in use</span>
                                    )}
                                </span>
                                {option.detail && (
                                    <span className='-mt-1 text-xs text-ink-faint'>
                                        {option.detail}
                                    </span>
                                )}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </Dialog>
    );
};

const Vault = () => {
    const { owned, pending, username, isLoading, isError } = useVault();
    const [faction, setFaction] = useState('');
    const [search, setSearch] = useState('');
    const [picking, setPicking] = useState();
    const [redeeming, setRedeeming] = useState();

    const groups = useMemo(() => groupByCard(owned), [owned]);
    const factionFilters = useMemo(() => {
        const owned = new Set(groups.map((group) => group.faction));
        return FactionFilters.filter((option) => !option.id || owned.has(option.id));
    }, [groups]);
    const shownFaction = factionFilters.some((option) => option.id === faction) ? faction : '';
    const shown = groups.filter(
        (group) =>
            (!shownFaction || group.faction === shownFaction) &&
            (!search.trim() || group.cardName?.toLowerCase().includes(search.trim().toLowerCase()))
    );
    const pickingGroup = picking && groups.find((group) => group.cardCode === picking);

    let content;
    if (!username) {
        content = <Notice kind='info'>Log in to see your Vault.</Notice>;
    } else if (isLoading) {
        content = <LoadingSpinner className='py-10' />;
    } else if (isError) {
        content = (
            <Notice kind='error'>Your Vault couldn&apos;t be loaded. Try again later.</Notice>
        );
    } else if (groups.length === 0) {
        content = (
            <p className='py-10 text-center text-sm text-ink-dim'>
                No alt arts yet. They&apos;re given out at events and by the site&apos;s team, and
                appear here once you redeem them.
            </p>
        );
    } else {
        content = (
            <div className='flex flex-col gap-4'>
                <div className='flex flex-col gap-3 sm:flex-row sm:items-end'>
                    {factionFilters.length > 2 && (
                        <div
                            role='group'
                            aria-label='Faction'
                            className='-mx-5.5 flex gap-1.5 overflow-x-auto px-5.5 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0'
                        >
                            {factionFilters.map((option) => (
                                <button
                                    key={option.id}
                                    type='button'
                                    aria-pressed={shownFaction === option.id}
                                    onClick={() => setFaction(option.id)}
                                    className={classNames(
                                        'shrink-0 rounded border px-3 py-1 text-sm whitespace-nowrap transition-colors',
                                        shownFaction === option.id
                                            ? 'border-gold bg-quiet text-ink'
                                            : 'border-gold-hair text-ink-dim hover:bg-quiet'
                                    )}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    )}
                    <Field
                        aria-label='Search cards'
                        placeholder='Search cards'
                        className='sm:ms-auto sm:w-56'
                        value={search}
                        onValueChange={setSearch}
                    />
                </div>
                {shown.length === 0 ? (
                    <p className='py-6 text-center text-sm text-ink-dim'>No arts match.</p>
                ) : (
                    <ul className='grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6'>
                        {shown.map((group) => (
                            <Tile
                                key={group.cardCode}
                                group={group}
                                onOpen={() => setPicking(group.cardCode)}
                            />
                        ))}
                    </ul>
                )}
            </div>
        );
    }

    return (
        <Page size='wide'>
            <Frame
                title='Vault'
                description='Your alternate art cards. Choose the art each card shows; everyone at the table sees it, unless they turn alt arts off.'
                actions={
                    username && (
                        <div className='flex flex-wrap gap-2'>
                            {pending.length > 0 && (
                                <Button variant='primary' onPress={() => setRedeeming('pending')}>
                                    Redeem
                                    <VaultBadge
                                        count={pending.length}
                                        className='bg-accent-foreground text-accent'
                                    />
                                </Button>
                            )}
                            <Button variant='tertiary' onPress={() => setRedeeming('code')}>
                                Redeem a code
                            </Button>
                        </div>
                    )
                }
            >
                {content}
            </Frame>
            {pickingGroup && (
                <Picker
                    group={pickingGroup}
                    username={username}
                    onClose={() => setPicking(undefined)}
                />
            )}
            {redeeming && (
                <RedeemDialog
                    mode={redeeming}
                    pending={pending}
                    username={username}
                    onLater={() => setRedeeming(undefined)}
                    onClose={() => setRedeeming(undefined)}
                />
            )}
        </Page>
    );
};

export default Vault;
