import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faClone, faRotateLeft, faSearch } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { useDispatch, useSelector } from 'react-redux';

import Page from './Page';
import Frame from '../Components/Site/Frame';
import Dialog from '../Components/Site/Dialog';
import Field from '../Components/Site/Field';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import Notice from '../Components/Site/Notice';
import Pager from '../Components/Site/Pager';
import FactionFilter from '../Components/Table/FactionFilter';
import PendingButton from '../Components/Site/PendingButton';
import RedeemDialog from '../Components/AltArts/RedeemDialog';
import AltArtBadge from '../Components/AltArts/AltArtBadge';
import { useAltArts } from '../Components/AltArts/useAltArts';
import CardHoverable from '../Components/Images/CardHoverable';
import { cardLabelOf, failureMessage, isLandscape } from '../Components/AltArts/altArtFormat';
import { altArtImageSrc, cardImageSrc } from '../cardImageSrc';
import { Constants } from '../constants';
import { createMockAltArtCollection, isMockMode } from '../dev/mockData';
import { navigate } from '../redux/reducers/navigation';
import { useGetCardsQuery, useSetAltArtInUseMutation } from '../redux/middleware/api';

const Legend = ({ items }) => (
    <p className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-faint'>
        {items.map((item) => (
            <span key={item.label} className='flex items-center gap-1.5'>
                {item.mark} {item.label}
            </span>
        ))}
    </p>
);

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

const TilesPerPage = 48;

const FactionOptions = [...Constants.Factions, { name: 'Neutral', value: 'neutral' }];

const markClassName =
    'flex h-6 items-center justify-center rounded-full bg-panel/90 text-xs text-gold shadow-md ring-1 ring-gold-line';

const InUseMark = ({ className = 'absolute left-1.5 top-1.5' }) => (
    <span
        role='img'
        aria-label='In use'
        title='In use'
        className={classNames(markClassName, 'w-6', className)}
    >
        <FontAwesomeIcon icon={faCheck} />
    </span>
);

const OriginalMark = ({ className = 'absolute left-1.5 top-1.5' }) => (
    <span
        role='img'
        aria-label='Original in use'
        title='Original in use'
        className={classNames(markClassName, 'w-6', className)}
    >
        <FontAwesomeIcon icon={faRotateLeft} />
    </span>
);

const CountMark = ({ count, className = 'absolute right-1.5 top-1.5' }) => (
    <span
        role='img'
        aria-label={`${count} alt arts`}
        title={`${count} alt arts`}
        className={classNames(markClassName, 'w-6', className)}
    >
        <FontAwesomeIcon icon={faClone} />
    </span>
);

const Tile = ({ group, onOpen }) => {
    const inUse = group.arts.find((art) => art.inUse);
    const shownArt = inUse ?? group.arts[0];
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
                        src={altArtImageSrc(shownArt.publicId)}
                        alt=''
                        loading='lazy'
                        className={classNames(
                            'w-full rounded-md border object-cover transition duration-150 group-hover:-translate-y-0.5 motion-reduce:transition-none',
                            landscape ? 'aspect-419/304' : 'aspect-304/419',
                            inUse
                                ? 'border-gold-line'
                                : 'border-gold-hair opacity-55 group-hover:opacity-80'
                        )}
                    />
                    {inUse ? <InUseMark /> : <OriginalMark />}
                    {group.arts.length > 1 && <CountMark count={group.arts.length} />}
                </span>
                <span className='truncate text-sm text-ink'>{group.cardLabel}</span>
                <span className='-mt-1.5 truncate text-xs text-ink-faint'>
                    {inUse ? inUse.occasion : 'Original in use'}
                </span>
            </button>
        </li>
    );
};

const Picker = ({ group, isOpen, onSetInUse, onClose }) => {
    const [isLoading, setIsLoading] = useState(false);
    const inUseId = group.arts.find((art) => art.inUse)?._id ?? null;
    const [choice, setChoice] = useState(inUseId);
    const [wasOpen, setWasOpen] = useState(isOpen);
    const landscape = isLandscape(group.cardType);

    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setChoice(inUseId);
        }
    }

    const save = async () => {
        setIsLoading(true);
        try {
            await onSetInUse(group.cardCode, choice);
            toast.success('Art changed');
            onClose();
        } catch (err) {
            toast.error(failureMessage('change the art', err));
        } finally {
            setIsLoading(false);
        }
    };

    const options = [
        { id: null, label: 'Original', src: cardImageSrc(group.cardCode) },
        ...group.arts.map((art) => ({
            id: art._id,
            publicId: art.publicId,
            label: art.occasion,
            detail: [art.description, art.artist && `Art by ${art.artist}`]
                .filter(Boolean)
                .join(' · '),
            src: altArtImageSrc(art.publicId)
        }))
    ];
    const threeAcross = options.length === 3 || options.length > 4;

    return (
        <Dialog
            isOpen={isOpen}
            size='lg'
            className={threeAcross ? 'sm:max-w-2xl' : undefined}
            onOpenChange={(open) => !open && !isLoading && onClose()}
            title={group.cardLabel}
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
                aria-label={`Art for ${group.cardLabel}`}
                className={classNames(
                    'mt-3 grid grid-cols-1 gap-4',
                    threeAcross ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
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
                                className='group flex w-full items-start gap-3 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gold sm:flex-col sm:gap-1.5'
                            >
                                <CardHoverable
                                    code={group.cardCode}
                                    art={option.publicId}
                                    overDialogs
                                    touchDelay={300}
                                    className={classNames(
                                        'relative block shrink-0 sm:w-full',
                                        landscape ? 'w-32' : 'w-24'
                                    )}
                                >
                                    <img
                                        src={option.src}
                                        alt=''
                                        className={classNames(
                                            'w-full rounded-md object-cover ring-offset-2 ring-offset-overlay transition-opacity duration-150',
                                            landscape ? 'aspect-419/304' : 'aspect-304/419',
                                            selected
                                                ? 'ring-2 ring-selected'
                                                : 'opacity-80 group-hover:opacity-100'
                                        )}
                                    />
                                    {option.id === inUseId && <InUseMark />}
                                </CardHoverable>
                                <span className='flex min-w-0 flex-col gap-0.5'>
                                    <span className='text-sm text-ink'>{option.label}</span>
                                    {option.detail && (
                                        <span className='text-xs text-ink-faint'>
                                            {option.detail}
                                        </span>
                                    )}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </Dialog>
    );
};

const AltArts = () => {
    const dispatch = useDispatch();
    const live = useAltArts();
    const [mock, setMock] = useState(() =>
        import.meta.env.DEV && isMockMode() ? createMockAltArtCollection() : null
    );
    const { owned, pending } = mock ?? live;
    const username = mock ? 'designreview' : live.username;
    const { isLoading, isError } = mock ? {} : live;
    const [setInUse] = useSetAltArtInUseMutation();
    const requestedCard = new URLSearchParams(useSelector((state) => state.navigation.search)).get(
        'card'
    );
    const [factions, setFactions] = useState([]);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [picking, setPicking] = useState();
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const [redeeming, setRedeeming] = useState();
    const [isRedeemOpen, setIsRedeemOpen] = useState(false);

    const openRedeem = (mode) => {
        setRedeeming(mode);
        setIsRedeemOpen(true);
    };

    const { data: cards } = useGetCardsQuery({});
    const groups = useMemo(
        () =>
            groupByCard(owned).map((group) => ({
                ...group,
                cardLabel: cardLabelOf(cards, group.cardCode) ?? group.cardName
            })),
        [owned, cards]
    );
    const setArtInUse = async (cardCode, grantId) => {
        if (!mock) {
            await setInUse({ username, cardCode, grantId }).unwrap();
            return;
        }

        setMock((current) => ({
            ...current,
            owned: current.owned.map((art) =>
                art.cardCode === cardCode ? { ...art, inUse: art._id === grantId } : art
            )
        }));
    };

    const redeemMock = async (grantId) => {
        const art = mock.pending.find((item) => item._id === grantId);
        const redeemed = {
            ...art,
            status: 'redeemed',
            inUse: !mock.owned.some((item) => item.cardCode === art.cardCode && item.inUse)
        };
        setMock((current) => ({
            owned: [...current.owned, redeemed],
            pending: current.pending.filter((item) => item._id !== grantId)
        }));

        return redeemed;
    };

    const factionOptions = useMemo(() => {
        const owned = new Set(groups.map((group) => group.faction));
        return FactionOptions.filter((option) => owned.has(option.value));
    }, [groups]);
    const shownFactions = factions.filter((faction) =>
        factionOptions.some((option) => option.value === faction)
    );
    const searchText = search.trim().toLowerCase();
    const shown = groups.filter(
        (group) =>
            (shownFactions.length === 0 || shownFactions.includes(group.faction)) &&
            (!searchText || group.cardLabel?.toLowerCase().includes(searchText))
    );
    const pickingGroup = picking && groups.find((group) => group.cardCode === picking);
    const pageCount = Math.max(1, Math.ceil(shown.length / TilesPerPage));
    const shownPage = Math.min(page, pageCount);
    const tiles = shown.slice((shownPage - 1) * TilesPerPage, shownPage * TilesPerPage);

    useEffect(() => setPage(1), [factions, search]);

    useEffect(() => {
        if (requestedCard && groups.some((group) => group.cardCode === requestedCard)) {
            setPicking(requestedCard);
            setIsPickerOpen(true);
            dispatch(navigate('/alt-arts', '', true));
        }
    }, [requestedCard, groups, dispatch]);

    const legend = [
        groups.some((group) => group.arts.some((art) => art.inUse)) && {
            label: 'Alt art in use',
            mark: <InUseMark className='' />
        },
        groups.some((group) => !group.arts.some((art) => art.inUse)) && {
            label: 'Original in use',
            mark: <OriginalMark className='' />
        },
        groups.some((group) => group.arts.length > 1) && {
            label: 'More than one alt art',
            mark: <CountMark count={2} className='' />
        }
    ].filter(Boolean);

    let content;
    if (!username) {
        content = <Notice kind='info'>Log in to see your alt arts.</Notice>;
    } else if (isLoading) {
        content = <LoadingSpinner className='py-10' />;
    } else if (isError) {
        content = (
            <Notice kind='error'>Your alt arts couldn&apos;t be loaded. Try again later.</Notice>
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
                <div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
                    <Field
                        aria-label='Search cards'
                        placeholder='Search cards'
                        className='w-full sm:w-64'
                        startContent={<FontAwesomeIcon icon={faSearch} />}
                        value={search}
                        onValueChange={setSearch}
                    />
                    {factionOptions.length > 1 && (
                        <FactionFilter
                            factions={factionOptions}
                            filter={shownFactions}
                            setFilter={setFactions}
                        />
                    )}
                    <div className='sm:ms-auto'>
                        <Legend items={legend} />
                    </div>
                </div>
                {shown.length === 0 ? (
                    <p className='py-6 text-center text-sm text-ink-dim'>No arts match.</p>
                ) : (
                    <ul className='grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6'>
                        {tiles.map((group) => (
                            <Tile
                                key={group.cardCode}
                                group={group}
                                onOpen={() => {
                                    setPicking(group.cardCode);
                                    setIsPickerOpen(true);
                                }}
                            />
                        ))}
                    </ul>
                )}
                {pageCount > 1 && (
                    <Pager
                        className='self-center'
                        page={shownPage}
                        total={pageCount}
                        onChange={setPage}
                    />
                )}
            </div>
        );
    }

    return (
        <Page size='wide'>
            <Frame
                title='Alt Arts'
                description='Your alternate art cards. Choose the art each card shows; everyone at the table sees it, unless they turn alt arts off.'
                actions={
                    username && (
                        <div className='flex flex-wrap gap-2'>
                            {pending.length > 0 && (
                                <Button variant='primary' onPress={() => openRedeem('pending')}>
                                    Redeem
                                    <AltArtBadge count={pending.length} isInverted />
                                </Button>
                            )}
                            {!mock && (
                                <Button variant='tertiary' onPress={() => openRedeem('code')}>
                                    Redeem a code
                                </Button>
                            )}
                        </div>
                    )
                }
            >
                {content}
            </Frame>
            {pickingGroup && (
                <Picker
                    isOpen={isPickerOpen}
                    group={pickingGroup}
                    onSetInUse={setArtInUse}
                    onClose={() => setIsPickerOpen(false)}
                />
            )}
            {redeeming && (
                <RedeemDialog
                    isOpen={isRedeemOpen}
                    mode={redeeming}
                    pending={pending}
                    owned={owned}
                    username={username}
                    redeemGrant={mock ? redeemMock : undefined}
                    setArtInUse={mock ? setArtInUse : undefined}
                    onLater={() => setIsRedeemOpen(false)}
                    onClose={() => setIsRedeemOpen(false)}
                />
            )}
        </Page>
    );
};

export default AltArts;
