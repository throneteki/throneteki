import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import Dialog from '../../Components/Site/Dialog';
import Field, { TextAreaField } from '../../Components/Site/Field';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import Notice from '../../Components/Site/Notice';
import Pager from '../../Components/Site/Pager';
import PendingButton from '../../Components/Site/PendingButton';
import SelectField from '../../Components/Site/SelectField';
import Tag from '../../Components/Site/Tag';
import {
    ArtStatusLabels,
    errorMessage,
    formatDay,
    grantMethod,
    grantStatus
} from '../../Components/Vault/vaultFormat';
import { useGetAltArtGrantsQuery, useRevokeAltArtGrantMutation } from '../../redux/middleware/api';
import { useDebounced } from '../../useDebounced';

const StatusFilters = [
    { id: '', label: 'All' },
    { id: 'redeemed', label: 'Redeemed' },
    { id: 'waiting', label: 'Waiting' },
    { id: 'unused', label: 'Unused code' },
    { id: 'expired', label: 'Expired' },
    { id: 'revoked', label: 'Revoked' }
];

const MethodFilters = [
    { id: '', label: 'Any method' },
    { id: 'direct', label: 'Direct' },
    { id: 'code', label: 'Code' }
];

const FilterChips = ({ label, options, value, onChange }) => (
    <div role='group' aria-label={label} className='flex flex-wrap gap-1.5'>
        {options.map((option) => (
            <button
                key={option.id}
                type='button'
                aria-pressed={value === option.id}
                onClick={() => onChange(option.id)}
                className={classNames(
                    'rounded border px-3 py-1 text-sm transition-colors',
                    value === option.id
                        ? 'border-gold bg-quiet text-ink'
                        : 'border-gold-hair text-ink-dim hover:bg-quiet'
                )}
            >
                {option.label}
            </button>
        ))}
    </div>
);

const RevokeDialog = ({ grant, art, onClose }) => {
    const [reason, setReason] = useState('');
    const [revoke, { isLoading }] = useRevokeAltArtGrantMutation();

    const onRevoke = async () => {
        try {
            await revoke({ id: grant._id, reason: reason.trim() }).unwrap();
            toast.success('Revoked');
            onClose();
        } catch (err) {
            toast.error(errorMessage(err, 'It could not be revoked'));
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
            isOpen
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
                <b className='font-medium text-ink'>
                    {art.cardName} · {art.name}
                </b>{' '}
                {who}.{' '}
                {grant.status === 'redeemed'
                    ? 'They stop using it from their next game.'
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

const GrantRow = ({ grant, canRevoke, onRevoke }) => {
    const status = grantStatus(grant);
    const waitingUntil =
        grant.status === 'pending' && grant.expiresAt
            ? ` · until ${formatDay(grant.expiresAt)}`
            : '';

    return (
        <li className='flex flex-col gap-2 border-b border-gold-hair py-2.5 sm:flex-row sm:items-center sm:gap-4'>
            <div className='min-w-0 sm:w-44'>
                {grant.username ? (
                    <span className='text-ink'>{grant.username}</span>
                ) : (
                    <span className='text-ink-faint'>Not claimed</span>
                )}
            </div>
            <div className='flex flex-1 flex-wrap items-center gap-1.5'>
                <Tag>{grantMethod(grant)}</Tag>
                <Tag tone={status.tone}>
                    {status.label}
                    {grant.status === 'revoked' && grant.revokeReason && ` · ${grant.revokeReason}`}
                    {waitingUntil}
                </Tag>
            </div>
            <div className='text-xs tabular-nums text-ink-faint sm:w-56 sm:text-right'>
                Sent {formatDay(grant.sentAt)}
                {grant.sentBy && ` by ${grant.sentBy}`}
                {grant.redeemedAt && (
                    <>
                        <br />
                        Redeemed {formatDay(grant.redeemedAt)}
                    </>
                )}
            </div>
            <div className='sm:w-20 sm:text-right'>
                {canRevoke && ['pending', 'redeemed'].includes(grant.status) && (
                    <Button size='sm' variant='ghost' className='text-danger' onPress={onRevoke}>
                        Revoke
                    </Button>
                )}
            </div>
        </li>
    );
};

const TrackingTab = ({ arts, canRevoke }) => {
    const [artId, setArtId] = useState(arts[0]?._id ?? null);
    const [status, setStatus] = useState('');
    const [method, setMethod] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [revoking, setRevoking] = useState();
    const username = useDebounced(search.trim(), 300);
    const art = arts.find((item) => item._id === artId);
    const { data, isLoading, isFetching, isError } = useGetAltArtGrantsQuery(
        { id: artId, status, method, username, page },
        { skip: !artId }
    );
    const grants = data?.grants;
    const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

    useEffect(() => setPage(1), [artId, status, method, username]);

    useEffect(() => {
        if (page > pageCount) {
            setPage(pageCount);
        }
    }, [page, pageCount]);

    if (arts.length === 0) {
        return (
            <p className='py-6 text-center text-sm text-ink-dim'>
                No alt arts yet, so there is nothing to track.
            </p>
        );
    }

    let content;
    if (isLoading) {
        content = <LoadingSpinner className='py-10' />;
    } else if (isError) {
        content = <Notice kind='error'>The list couldn&apos;t be loaded.</Notice>;
    } else if (!grants?.length) {
        content = (
            <p className='py-6 text-center text-sm text-ink-dim'>
                {status || method || username
                    ? 'Nothing matches these filters.'
                    : 'This art hasn’t been sent yet. Send it from the Send tab.'}
            </p>
        );
    } else {
        content = (
            <>
                <ul
                    className={classNames(
                        'border-t border-gold-hair transition-opacity',
                        isFetching && 'opacity-60'
                    )}
                >
                    {grants.map((grant) => (
                        <GrantRow
                            key={grant._id}
                            grant={grant}
                            canRevoke={canRevoke}
                            onRevoke={() => setRevoking(grant)}
                        />
                    ))}
                </ul>
                {pageCount > 1 && (
                    <Pager
                        className='self-center'
                        page={page}
                        total={pageCount}
                        onChange={setPage}
                    />
                )}
            </>
        );
    }

    return (
        <div className='flex flex-col gap-4'>
            <SelectField
                label='Art'
                className='max-w-xl'
                value={artId}
                onChange={setArtId}
                items={arts.map((item) => ({
                    id: item._id,
                    label: `${item.cardName || item.cardCode} · ${item.name} (${ArtStatusLabels[item.status]})`
                }))}
            />
            {art && (
                <dl className='flex flex-wrap gap-x-6 gap-y-2'>
                    {[
                        ['sent', art.sent],
                        ['redeemed', art.redeemed],
                        ['waiting', art.waiting],
                        ['unused codes', art.unusedCodes],
                        ['revoked', art.revoked]
                    ].map(([label, value]) => (
                        <div key={label} className='flex flex-col'>
                            <dd className='text-xl tabular-nums text-ink'>{value}</dd>
                            <dt className='text-xs text-ink-faint'>{label}</dt>
                        </div>
                    ))}
                </dl>
            )}
            <div className='flex flex-col gap-2'>
                <Field
                    aria-label='Search usernames'
                    className='max-w-xs'
                    placeholder='Search usernames'
                    startContent={<FontAwesomeIcon icon={faSearch} />}
                    value={search}
                    onValueChange={setSearch}
                />
                <FilterChips
                    label='Status'
                    options={StatusFilters}
                    value={status}
                    onChange={setStatus}
                />
                <FilterChips
                    label='Method'
                    options={MethodFilters}
                    value={method}
                    onChange={setMethod}
                />
            </div>
            {content}
            {revoking && (
                <RevokeDialog grant={revoking} art={art} onClose={() => setRevoking(undefined)} />
            )}
        </div>
    );
};

export default TrackingTab;
