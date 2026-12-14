import React, { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button, Tooltip } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilter, faSearch } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import ConfirmDialog from '../../Components/Site/ConfirmDialog';
import Dialog from '../../Components/Site/Dialog';
import Field, { TextAreaField } from '../../Components/Site/Field';
import ReactTable from '../../Components/Table/ReactTable';
import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';
import { FilterChipGroup } from '../../Components/Site/FilterChip';
import {
    ArtStatusLabels,
    artLabel,
    failureMessage,
    formatDay,
    grantMethod,
    grantStatus
} from '../../Components/AltArts/altArtFormat';
import {
    useGetAltArtGrantTotalsQuery,
    useGetAltArtGrantsQuery,
    useDeleteAltArtCodeMutation,
    useGetAltArtOptionsQuery,
    useRevokeAltArtGrantMutation
} from '../../redux/middleware/api';
import { useDebounced } from '../../useDebounced';
import SearchPickerField from './SearchPickerField';
import ActiveSends from './ActiveSends';
import { navigate } from '../../redux/reducers/navigation';
import { mockSearch } from '../../dev/mockData';
import { ArtThumb } from './ArtsTab';

const StatusOptions = [
    { value: 'redeemed', label: 'Redeemed' },
    { value: 'waiting', label: 'Waiting' },
    { value: 'unused', label: 'Unused code' },
    { value: 'expired', label: 'Expired' },
    { value: 'revoked', label: 'Revoked' }
];

const MethodOptions = [
    { value: 'direct', label: 'Direct' },
    { value: 'code', label: 'Code' }
];

const RevokeDialog = ({ grant, isOpen, onClose }) => {
    const [reason, setReason] = useState('');
    const [revoke, { isLoading }] = useRevokeAltArtGrantMutation();

    const onRevoke = async () => {
        try {
            await revoke({ id: grant._id, reason: reason.trim() }).unwrap();
            toast.success(
                grant.username
                    ? `Art revoked from ${grant.username}`
                    : `Code ··${grant.codeHint} revoked`
            );
            onClose();
        } catch (err) {
            toast.error(failureMessage('revoke the art', err));
        }
    };

    const who = grant.username ? (
        <>
            from <b className='font-medium text-ink'>{grant.username}</b>
        </>
    ) : (
        <>for unused code ··{grant.codeHint}</>
    );

    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title='Revoke this art?'
            footer={
                <div className='flex w-full justify-end gap-2'>
                    <Button variant='tertiary' onPress={onClose}>
                        Cancel
                    </Button>
                    <PendingButton
                        variant='danger'
                        isDisabled={!reason.trim()}
                        isPending={isLoading}
                        onPress={onRevoke}
                    >
                        Revoke
                    </PendingButton>
                </div>
            }
        >
            <p className='text-sm text-ink-dim'>
                <b className='font-medium text-ink'>{artLabel(grant)}</b> {who}.{' '}
                {grant.status === 'redeemed'
                    ? 'It is removed from their alt arts.'
                    : 'It can no longer be redeemed.'}
            </p>
            <TextAreaField
                className='mt-3'
                label='Reason'
                description='Required. Kept with the record.'
                rows={3}
                maxLength={200}
                value={reason}
                onValueChange={setReason}
                isRequired
            />
        </Dialog>
    );
};

const OneArtMark = () => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Tooltip delay={0} closeDelay={100} isOpen={isOpen} onOpenChange={setIsOpen}>
            <Tooltip.Trigger
                aria-label='Totals for the chosen art only'
                className='self-center text-sm text-gold'
                onPointerEnter={() => setIsOpen(true)}
                onPointerLeave={() => setIsOpen(false)}
            >
                <FontAwesomeIcon icon={faFilter} />
            </Tooltip.Trigger>
            <Tooltip.Content showArrow>Totals for the chosen art only</Tooltip.Content>
        </Tooltip>
    );
};

const grantArt = (grant) => ({
    cardCode: grant.cardCode,
    publicId: grant.publicId,
    cardType: grant.cardType,
    status: grant.artStatus
});

const GrantTags = ({ grant }) => {
    const status = grantStatus(grant);
    const waitingUntil =
        grant.status === 'pending' && grant.expiresAt
            ? ` · until ${formatDay(grant.expiresAt)}`
            : '';

    return (
        <span className='flex flex-wrap items-center gap-1.5'>
            <Tag>{grantMethod(grant)}</Tag>
            <Tag tone={status.tone}>
                {status.label}
                {grant.status === 'revoked' && grant.revokeReason && ` · ${grant.revokeReason}`}
                {waitingUntil}
            </Tag>
        </span>
    );
};

const GrantPlayer = ({ grant }) =>
    grant.username ? (
        <span className='text-ink'>{grant.username}</span>
    ) : (
        <span className='text-ink-faint'>Not claimed</span>
    );

const GrantDates = ({ grant }) => (
    <>
        Sent {formatDay(grant.sentAt)}
        {grant.sentBy && ` by ${grant.sentBy}`}
        {grant.redeemedAt && (
            <>
                <br />
                Redeemed {formatDay(grant.redeemedAt)}
            </>
        )}
        {grant.note && (
            <>
                <br />
                Admin note: {grant.note}
            </>
        )}
    </>
);

const useGrantRows = ({ pageIndex, pageSize, artId, statuses, methods, username }) => {
    const result = useGetAltArtGrantsQuery({
        artId,
        statuses,
        methods,
        username,
        page: pageIndex,
        pageSize
    });

    return {
        ...result,
        data: result.data && { data: result.data.grants, totalCount: result.data.total }
    };
};

const isUnusedCode = (grant) =>
    grant.viaCode && !grant.userId && ['pending', 'expired'].includes(grant.status);

const TrackingTab = ({ artId, onArtChange, startedSendIds }) => {
    const dispatch = useDispatch();
    const { data: arts = [] } = useGetAltArtOptionsQuery();
    const artItems = useMemo(
        () =>
            arts.map((item) => ({
                id: item._id,
                label: `${artLabel(item)} (${ArtStatusLabels[item.status]})`
            })),
        [arts]
    );
    const [statuses, setStatuses] = useState([]);
    const [methods, setMethods] = useState([]);
    const [search, setSearch] = useState('');
    const [revoking, setRevoking] = useState();
    const [isRevokeOpen, setIsRevokeOpen] = useState(false);
    const [deleting, setDeleting] = useState();
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [deleteCode] = useDeleteAltArtCodeMutation();
    const username = useDebounced(search.trim(), 300);
    const { currentData: totals } = useGetAltArtGrantTotalsQuery(artId ?? undefined);
    const filters = useMemo(
        () => ({ artId, statuses, methods, username }),
        [artId, statuses, methods, username]
    );

    const onDeleteCode = async () => {
        try {
            await deleteCode(deleting._id).unwrap();
            toast.success(`Code ··${deleting.codeHint} deleted`);
        } catch (err) {
            toast.error(failureMessage('delete the code', err));
        }
    };

    const revokeButton = (grant) => {
        const unused = isUnusedCode(grant);
        if (!unused && !['pending', 'redeemed'].includes(grant.status)) {
            return null;
        }

        return (
            <div className='relative z-10' onPointerDown={(event) => event.stopPropagation()}>
                <Button
                    size='sm'
                    variant='ghost'
                    className='text-danger'
                    onPress={() => {
                        if (unused) {
                            setDeleting(grant);
                            setIsDeleteOpen(true);
                        } else {
                            setRevoking(grant);
                            setIsRevokeOpen(true);
                        }
                    }}
                >
                    {unused ? 'Delete' : 'Revoke'}
                </Button>
            </div>
        );
    };

    const columns = [
        {
            id: 'art',
            header: 'Art',
            cell: ({ row }) => (
                <div className='flex min-w-48 items-center gap-3 whitespace-normal'>
                    <ArtThumb art={grantArt(row.original)} className='w-10' />
                    <span>
                        <span className='block text-ink'>{row.original.cardName}</span>
                        <span className='block text-xs text-ink-dim'>{row.original.occasion}</span>
                    </span>
                </div>
            ),
            meta: { colWidth: '30%' }
        },
        {
            id: 'player',
            header: 'Player',
            cell: ({ row }) => <GrantPlayer grant={row.original} />,
            meta: { colWidth: '16%' }
        },
        {
            id: 'status',
            header: 'Status',
            cell: ({ row }) => (
                <div className='whitespace-normal'>
                    <GrantTags grant={row.original} />
                </div>
            ),
            meta: { colWidth: '24%' }
        },
        {
            id: 'sent',
            header: 'Sent',
            cell: ({ row }) => (
                <span className='text-xs tabular-nums text-ink-faint'>
                    <GrantDates grant={row.original} />
                </span>
            ),
            meta: { colWidth: '20%', className: 'max-lg:hidden' }
        },
        {
            id: 'actions',
            header: '',
            cell: ({ row }) => <div className='flex justify-end'>{revokeButton(row.original)}</div>,
            meta: { colWidth: '10%' }
        }
    ];

    const renderCard = (row) => {
        const grant = row.original;

        return (
            <div className='flex items-start gap-3 py-3'>
                <ArtThumb art={grantArt(grant)} />
                <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
                    <div>
                        <GrantPlayer grant={grant} />
                        <p className='text-sm text-ink-dim'>
                            {grant.cardName} · {grant.occasion}
                        </p>
                    </div>
                    <GrantTags grant={grant} />
                    <span className='text-xs tabular-nums text-ink-faint'>
                        <GrantDates grant={grant} />
                    </span>
                </div>
                {revokeButton(grant)}
            </div>
        );
    };

    return (
        <div className='flex flex-col gap-4'>
            <ActiveSends startedSendIds={startedSendIds} />
            <div className='flex flex-wrap items-end gap-x-8 gap-y-3'>
                <SearchPickerField
                    label='Art'
                    className='flex w-full max-w-xl flex-col gap-1'
                    placeholder='All arts. Search cards and occasions'
                    items={artItems}
                    selectedKey={artId}
                    onSelectionChange={onArtChange}
                />
                {totals && (
                    <dl className='flex flex-wrap gap-x-6 gap-y-2'>
                        {artId && <OneArtMark />}
                        {[
                            ['sent', totals.sent],
                            ['redeemed', totals.redeemed],
                            ['waiting', totals.waiting],
                            ['unused codes', totals.unusedCodes],
                            ['revoked', totals.revoked]
                        ].map(([label, value]) => (
                            <div key={label} className='flex flex-col'>
                                <dd className='text-xl tabular-nums text-ink'>{value}</dd>
                                <dt className='text-xs text-ink-faint'>{label}</dt>
                            </div>
                        ))}
                    </dl>
                )}
                <Button
                    size='sm'
                    variant='tertiary'
                    className='ms-auto'
                    onPress={() => dispatch(navigate('/admin/alt-arts/sends', mockSearch()))}
                >
                    Send history
                </Button>
            </div>
            <div className='flex flex-wrap items-center gap-x-8 gap-y-3'>
                <Field
                    aria-label='Search usernames'
                    className='w-full sm:w-64'
                    placeholder='Search usernames'
                    startContent={<FontAwesomeIcon icon={faSearch} />}
                    value={search}
                    onValueChange={setSearch}
                />
                <div className='flex flex-wrap items-center gap-1.5'>
                    <FilterChipGroup
                        label='Status'
                        options={StatusOptions}
                        value={statuses}
                        onChange={setStatuses}
                    />
                    <span aria-hidden className='mx-1.5 h-4 w-px bg-gold-hair' />
                    <FilterChipGroup
                        label='Method'
                        options={MethodOptions}
                        value={methods}
                        onChange={setMethods}
                    />
                </div>
            </div>
            <ReactTable
                remote
                disableSelection
                columns={columns}
                dataLoadFn={useGrantRows}
                dataLoadArg={filters}
                pageResetKey={JSON.stringify(filters)}
                emptyContent='No art has been sent yet. Send one from the Send tab.'
                renderCard={renderCard}
            />
            <ConfirmDialog
                isOpen={isDeleteOpen}
                isDestructive
                title='Delete this code?'
                message={
                    deleting &&
                    `Code ··${deleting.codeHint} for ${artLabel(deleting)} was never used. Deleting it removes it for good, and anyone holding it can no longer redeem it.`
                }
                okLabel='Delete'
                cancelLabel='Keep it'
                onOpenChange={setIsDeleteOpen}
                onCancel={() => setIsDeleteOpen(false)}
                onOk={() => {
                    setIsDeleteOpen(false);
                    onDeleteCode();
                }}
            />
            {revoking && (
                <RevokeDialog
                    key={revoking._id}
                    grant={revoking}
                    isOpen={isRevokeOpen}
                    onClose={() => setIsRevokeOpen(false)}
                />
            )}
        </div>
    );
};

export default TrackingTab;
