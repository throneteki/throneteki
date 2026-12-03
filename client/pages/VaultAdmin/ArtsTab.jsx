import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import ConfirmDialog from '../../Components/Site/ConfirmDialog';
import Field from '../../Components/Site/Field';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import Notice from '../../Components/Site/Notice';
import Pager from '../../Components/Site/Pager';
import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';
import FilterChips from '../../Components/Vault/FilterChips';
import { ArtStatusLabels, errorMessage, isLandscape } from '../../Components/Vault/vaultFormat';
import { useGetAltArtsQuery, useSetAltArtStatusMutation } from '../../redux/middleware/api';
import { useDebounced } from '../../useDebounced';
import ArtEditor from './ArtEditor';

const StatusTone = { draft: 'warning', active: 'success', retired: undefined };

const StatusFilters = [
    { id: 'current', label: 'Active and drafts' },
    { id: 'draft', label: 'Drafts' },
    { id: 'active', label: 'Active' },
    { id: 'retired', label: 'Retired' }
];

export const ArtThumb = ({ art, className }) => (
    <img
        src={`/img/alt-arts/${art.publicId}.png`}
        alt=''
        loading='lazy'
        className={classNames(
            'shrink-0 rounded border border-gold-hair object-cover',
            isLandscape(art.cardType) ? 'aspect-419/304 w-20' : 'aspect-304/419 w-14',
            art.status === 'retired' && 'opacity-60 grayscale',
            className
        )}
    />
);

const ArtRow = ({ art, isLocked, pendingAction, onEdit, onAction }) => (
    <li className='flex flex-col gap-3 border-b border-gold-hair py-3 sm:flex-row sm:items-center sm:gap-5'>
        <ArtThumb art={art} />
        <div className='min-w-0 flex-1'>
            <p className='flex flex-wrap items-center gap-2 text-ink'>
                {art.cardName || art.cardCode}
                <span className='text-ink-dim'>· {art.occasion}</span>
                <Tag tone={StatusTone[art.status]}>{ArtStatusLabels[art.status]}</Tag>
            </p>
            {(art.description || art.artist) && (
                <p className='text-sm text-ink-dim'>
                    {[art.description, art.artist && `Art by ${art.artist}`]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
            )}
            <p className='mt-1 text-xs tabular-nums text-ink-faint'>
                {art.sent} sent · {art.redeemed} redeemed · {art.waiting} waiting ·{' '}
                {art.unusedCodes} unused codes · {art.revoked} revoked
            </p>
        </div>
        <div className='flex shrink-0 flex-wrap gap-1'>
            <Button size='sm' variant='tertiary' isDisabled={isLocked} onPress={onEdit}>
                Edit
            </Button>
            {art.status === 'draft' && (
                <PendingButton
                    size='sm'
                    variant='primary'
                    isDisabled={isLocked}
                    isPending={pendingAction === 'activate'}
                    onPress={() => onAction('activate')}
                >
                    Activate
                </PendingButton>
            )}
            {art.status === 'active' && (
                <PendingButton
                    size='sm'
                    variant='ghost'
                    className='text-danger'
                    isDisabled={isLocked}
                    isPending={pendingAction === 'retire'}
                    onPress={() => onAction('retire')}
                >
                    Retire
                </PendingButton>
            )}
        </div>
    </li>
);

const ArtsTab = () => {
    const [status, setStatusFilter] = useState('current');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [editing, setEditing] = useState();
    const [retiring, setRetiring] = useState();
    const [setStatus, { isLoading, originalArgs }] = useSetAltArtStatusMutation();
    const editorRef = useRef();
    const searched = useDebounced(search.trim(), 300);
    const {
        data,
        isLoading: isListLoading,
        isFetching,
        isError
    } = useGetAltArtsQuery({
        status,
        search: searched,
        page
    });
    const arts = data?.arts ?? [];
    const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

    useEffect(() => setPage(1), [status, searched]);

    useEffect(() => {
        if (page > pageCount) {
            setPage(pageCount);
        }
    }, [page, pageCount]);

    const startEditing = (art) => {
        setEditing(art);
        requestAnimationFrame(() =>
            editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        );
    };

    const changeStatus = async (art, action) => {
        try {
            await setStatus({ id: art._id, action }).unwrap();
            toast.success(
                action === 'activate'
                    ? 'Art activated. It can now be sent.'
                    : 'Art retired. Find it under Retired.'
            );
        } catch (err) {
            toast.error(errorMessage(err, 'The art could not be changed'));
        }
    };

    return (
        <div className='flex flex-col gap-6'>
            <div className='flex justify-end'>
                <Button
                    variant='primary'
                    isDisabled={!!editing}
                    onPress={() => startEditing('new')}
                >
                    New art
                </Button>
            </div>
            {editing && (
                <div ref={editorRef} className='scroll-mt-4'>
                    <ArtEditor
                        key={editing === 'new' ? 'new' : editing._id}
                        art={editing === 'new' ? undefined : editing}
                        onDone={() => setEditing(undefined)}
                    />
                </div>
            )}
            <div className='flex flex-col gap-2'>
                <Field
                    aria-label='Search arts'
                    className='max-w-xs'
                    placeholder='Search cards and occasions'
                    startContent={<FontAwesomeIcon icon={faSearch} />}
                    value={search}
                    onValueChange={setSearch}
                />
                <FilterChips
                    label='Status'
                    className='flex-wrap'
                    options={StatusFilters}
                    value={status}
                    onChange={setStatusFilter}
                />
            </div>
            {isListLoading ? (
                <LoadingSpinner className='py-10' />
            ) : isError ? (
                <Notice kind='error'>The alt arts couldn&apos;t be loaded.</Notice>
            ) : arts.length === 0 ? (
                <p className='py-6 text-center text-sm text-ink-dim'>
                    {searched || status !== 'current'
                        ? 'No arts match.'
                        : 'No alt arts yet. Create one from an image URL, then activate it to send it.'}
                </p>
            ) : (
                <ul
                    className={classNames(
                        'border-t border-gold-hair transition-opacity',
                        isFetching && 'opacity-60'
                    )}
                >
                    {arts.map((art) => (
                        <ArtRow
                            key={art._id}
                            art={art}
                            isLocked={!!editing}
                            pendingAction={
                                isLoading && originalArgs?.id === art._id
                                    ? originalArgs.action
                                    : undefined
                            }
                            onEdit={() => startEditing(art)}
                            onAction={(action) =>
                                action === 'retire' ? setRetiring(art) : changeStatus(art, action)
                            }
                        />
                    ))}
                </ul>
            )}
            {pageCount > 1 && (
                <Pager className='self-center' page={page} total={pageCount} onChange={setPage} />
            )}
            <ConfirmDialog
                isOpen={!!retiring}
                isDestructive
                title='Retire this art?'
                message="It can't be sent any more, and moves to the Retired filter. Players who own it keep it and can still use it."
                okLabel='Retire'
                cancelLabel='Keep it active'
                onOpenChange={(open) => !open && setRetiring(undefined)}
                onCancel={() => setRetiring(undefined)}
                onOk={() => {
                    changeStatus(retiring, 'retire');
                    setRetiring(undefined);
                }}
            />
        </div>
    );
};

export default ArtsTab;
