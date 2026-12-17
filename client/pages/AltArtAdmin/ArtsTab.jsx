import React, { useMemo, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import CardHoverable from '../../Components/Images/CardHoverable';
import ConfirmDialog from '../../Components/Site/ConfirmDialog';
import Field from '../../Components/Site/Field';
import ReactTable from '../../Components/Table/ReactTable';
import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';
import { FilterChipGroup } from '../../Components/Site/FilterChip';
import {
    ArtStatusLabels,
    artLabel,
    failureMessage,
    formatDay,
    isLandscape
} from '../../Components/AltArts/altArtFormat';
import { altArtImageSrc } from '../../cardImageSrc';
import {
    useDeleteAltArtMutation,
    useGetAltArtsQuery,
    useSetAltArtStatusMutation
} from '../../redux/middleware/api';
import { useDebounced } from '../../useDebounced';

const StatusTone = { draft: 'warning', active: 'success', retired: undefined };

const StatusOptions = [
    { value: 'draft', label: 'Draft' },
    { value: 'active', label: 'Active' },
    { value: 'retired', label: 'Retired' }
];

const DefaultStatuses = ['draft', 'active'];

export const ArtThumb = ({ art, className }) => (
    <CardHoverable code={art.cardCode} art={art.publicId} className='shrink-0'>
        <img
            src={altArtImageSrc(art.publicId)}
            alt=''
            loading='lazy'
            className={classNames(
                'rounded border border-gold-hair object-cover',
                isLandscape(art.cardType) ? 'aspect-419/304 w-20' : 'aspect-304/419 w-14',
                art.status === 'retired' && 'opacity-60 grayscale',
                className
            )}
        />
    </CardHoverable>
);

const ArtTitle = ({ art }) => (
    <div className='min-w-0 wrap-break-word'>
        <p className='text-ink'>{art.cardName || art.cardCode}</p>
        <p className='text-sm text-ink-dim'>{art.occasion}</p>
        {(art.description || art.artist) && (
            <p className='line-clamp-3 text-xs text-ink-faint'>
                {[art.description, art.artist && `Art by ${art.artist}`]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
        )}
    </div>
);

const artCounts = (art) =>
    `${art.sent} sent · ${art.redeemed} redeemed · ${art.waiting} waiting · ${art.unusedCodes} unused codes · ${art.revoked} revoked`;

const ArtActions = ({ art, pendingAction, onEdit, onAction, onSend }) => (
    <div
        className='relative z-10 flex flex-wrap gap-1 sm:justify-end'
        onPointerDown={(event) => event.stopPropagation()}
    >
        <Button size='sm' variant='tertiary' onPress={onEdit}>
            {art.status === 'draft' ? 'Edit' : 'View'}
        </Button>
        {art.status === 'draft' && (
            <>
                <PendingButton
                    size='sm'
                    variant='primary'
                    isPending={pendingAction === 'activate'}
                    onPress={() => onAction('activate')}
                >
                    Activate
                </PendingButton>
                <PendingButton
                    size='sm'
                    variant='ghost'
                    className='text-danger'
                    isPending={pendingAction === 'delete'}
                    onPress={() => onAction('delete')}
                >
                    Delete
                </PendingButton>
            </>
        )}
        {art.status === 'active' && (
            <>
                <Button size='sm' variant='primary' onPress={onSend}>
                    Send
                </Button>
                <PendingButton
                    size='sm'
                    variant='ghost'
                    className='text-danger'
                    isPending={pendingAction === 'retire'}
                    onPress={() => onAction('retire')}
                >
                    Retire
                </PendingButton>
            </>
        )}
    </div>
);

const useArtRows = ({ pageIndex, pageSize, statuses, search }) => {
    const result = useGetAltArtsQuery({ statuses, search, page: pageIndex, pageSize });

    return {
        ...result,
        data: result.data && { data: result.data.arts, totalCount: result.data.total }
    };
};

const ArtsTab = ({ onEdit, onSend }) => {
    const [statuses, setStatuses] = useState(DefaultStatuses);
    const [search, setSearch] = useState('');
    const [retiring, setRetiring] = useState();
    const [activating, setActivating] = useState();
    const [isActivateOpen, setIsActivateOpen] = useState(false);
    const [deleting, setDeleting] = useState();
    const [setStatus, { isLoading, originalArgs }] = useSetAltArtStatusMutation();
    const [deleteArt, { isLoading: isDeleting, originalArgs: deletingId }] =
        useDeleteAltArtMutation();
    const searched = useDebounced(search.trim(), 300);
    const filters = useMemo(() => ({ statuses, search: searched }), [statuses, searched]);

    const changeStatus = async (art, action) => {
        try {
            await setStatus({ id: art._id, action }).unwrap();
            toast.success(
                action === 'activate'
                    ? 'Art activated. It can now be sent.'
                    : 'Art retired. Owners keep it; turn on Retired to find it.'
            );
        } catch (err) {
            toast.error(
                failureMessage(action === 'activate' ? 'activate the art' : 'retire the art', err)
            );
        }
    };

    const removeArt = async (art) => {
        try {
            await deleteArt(art._id).unwrap();
            toast.success('Draft deleted');
        } catch (err) {
            toast.error(failureMessage('delete the draft', err));
        }
    };

    const pendingActionFor = (art) => {
        if (isDeleting && deletingId === art._id) {
            return 'delete';
        }

        return isLoading && originalArgs?.id === art._id ? originalArgs.action : undefined;
    };

    const actionsFor = (art) => (
        <ArtActions
            art={art}
            pendingAction={pendingActionFor(art)}
            onEdit={() => onEdit(art)}
            onAction={(action) => {
                if (action === 'retire') {
                    setRetiring(art);
                } else if (action === 'delete') {
                    setDeleting(art);
                } else {
                    setActivating(art);
                    setIsActivateOpen(true);
                }
            }}
            onSend={() => onSend(art)}
        />
    );

    const columns = [
        {
            id: 'art',
            header: 'Art',
            cell: ({ row }) => <ArtThumb art={row.original} />,
            meta: { colWidth: '10%' }
        },
        {
            id: 'card',
            header: 'Card',
            cell: ({ row }) => (
                <div className='min-w-48 max-w-lg whitespace-normal'>
                    <ArtTitle art={row.original} />
                </div>
            )
        },
        {
            id: 'status',
            header: 'Status',
            cell: ({ row }) => (
                <div className='flex flex-col items-start gap-1 whitespace-normal'>
                    <Tag tone={StatusTone[row.original.status]}>
                        {ArtStatusLabels[row.original.status]}
                    </Tag>
                    <span className='text-xs tabular-nums text-ink-faint'>
                        {artCounts(row.original)}
                    </span>
                </div>
            ),
            meta: { colWidth: '24%' }
        },
        {
            id: 'created',
            header: 'Created',
            cell: ({ row }) => (
                <span className='tabular-nums text-ink-dim'>
                    {formatDay(row.original.createdAt)}
                </span>
            ),
            meta: { colWidth: '12%', className: 'max-lg:hidden' }
        },
        {
            id: 'actions',
            header: '',
            cell: ({ row }) => actionsFor(row.original),
            meta: { colWidth: '22%' }
        }
    ];

    const renderCard = (row) => {
        const art = row.original;

        return (
            <div className='flex items-start gap-3 py-3'>
                <ArtThumb art={art} />
                <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
                    <div>
                        <ArtTitle art={art} />
                    </div>
                    <span className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-faint'>
                        <Tag tone={StatusTone[art.status]}>{ArtStatusLabels[art.status]}</Tag>
                        <span>Created {formatDay(art.createdAt)}</span>
                    </span>
                    <span className='text-xs tabular-nums text-ink-faint'>{artCounts(art)}</span>
                    {actionsFor(art)}
                </div>
            </div>
        );
    };

    return (
        <div className='flex flex-col gap-6'>
            <div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
                <Field
                    aria-label='Search arts'
                    className='w-full sm:w-64'
                    placeholder='Search cards and occasions'
                    startContent={<FontAwesomeIcon icon={faSearch} />}
                    value={search}
                    onValueChange={setSearch}
                />
                <FilterChipGroup
                    label='Status'
                    options={StatusOptions}
                    value={statuses}
                    onChange={setStatuses}
                />
            </div>
            <ReactTable
                remote
                disableSelection
                columns={columns}
                dataLoadFn={useArtRows}
                dataLoadArg={filters}
                pageResetKey={`${statuses.join()}|${searched}`}
                emptyContent='No alt arts yet. Create one from an image, then activate it to send it.'
                renderCard={renderCard}
            />
            <ConfirmDialog
                isOpen={isActivateOpen}
                title='Activate Alt Art'
                subtitle={activating && artLabel(activating)}
                okLabel='Activate'
                cancelLabel='Not yet'
                onOpenChange={setIsActivateOpen}
                onCancel={() => setIsActivateOpen(false)}
                onOk={() => {
                    changeStatus(activating, 'activate');
                    setIsActivateOpen(false);
                }}
            >
                <p className='text-ink-dim'>
                    Are you sure you want to activate this alt art? Once active:
                </p>
                <ul className='mt-2 flex list-disc flex-col gap-1 ps-5 text-ink-dim'>
                    <li>It can be sent to players.</li>
                    <li>It can no longer be edited or deleted.</li>
                    <li>To change it later, retire it and create a new one.</li>
                </ul>
            </ConfirmDialog>
            <ConfirmDialog
                isOpen={!!retiring}
                isDestructive
                title='Retire this art?'
                message="It can't be sent any more, and it's hidden from this list until you turn on Retired. Players who own it keep it and can still use it."
                okLabel='Retire'
                cancelLabel='Keep it active'
                onOpenChange={(open) => !open && setRetiring(undefined)}
                onCancel={() => setRetiring(undefined)}
                onOk={() => {
                    changeStatus(retiring, 'retire');
                    setRetiring(undefined);
                }}
            />
            <ConfirmDialog
                isOpen={!!deleting}
                isDestructive
                title={deleting && `Delete the draft of ${artLabel(deleting)}?`}
                message='The draft and its image are deleted, here and in storage. This can’t be undone.'
                okLabel='Delete'
                cancelLabel='Keep it'
                onOpenChange={(open) => !open && setDeleting(undefined)}
                onCancel={() => setDeleting(undefined)}
                onOk={() => {
                    removeArt(deleting);
                    setDeleting(undefined);
                }}
            />
        </div>
    );
};

export default ArtsTab;
