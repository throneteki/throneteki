import React, { useMemo, useRef, useState } from 'react';
import { Button } from '@heroui/react';
import { toast } from 'react-toastify';

import Dialog from '../../Components/Site/Dialog';
import Field, { TextAreaField } from '../../Components/Site/Field';
import Notice from '../../Components/Site/Notice';
import PendingButton from '../../Components/Site/PendingButton';
import RadioField from '../../Components/Site/RadioField';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import { artLabel, endOfDayIso, failureMessage } from '../../Components/Vault/vaultFormat';
import { downloadBlob } from '../../util';
import CardHoverable from '../../Components/Images/CardHoverable';
import { ArtCard, ArtDetails } from '../../Components/Vault/RedeemDialog';
import SearchPickerField from './SearchPickerField';
import { useModalState } from '../../useModalState';
import {
    useGenerateAltArtCodesMutation,
    useGetAltArtOptionsQuery,
    useGetAltArtQuery,
    usePreviewAltArtRecipientsMutation,
    useSendAltArtMutation
} from '../../redux/middleware/api';

const MaxCodes = 500;

const splitUsernames = (text) =>
    text
        .split(/[\n,]/)
        .map((name) => name.trim())
        .filter(Boolean);

const NameList = ({ title, names, tone }) =>
    names.length > 0 && (
        <div>
            <p className={tone === 'danger' ? 'text-sm text-danger' : 'text-sm text-ink-dim'}>
                {title} ({names.length})
            </p>
            <p className='text-sm wrap-break-word text-ink'>{names.join(', ')}</p>
        </div>
    );

const CodesResult = ({ codes, art, isOpen, onClose }) => {
    const downloadCsv = () => {
        const csvText = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const rows = codes.map((code) =>
            [code, csvText(art.cardName), csvText(art.occasion)].join(',')
        );
        downloadBlob(
            new Blob([`code,card,occasion\n${rows.join('\n')}\n`], { type: 'text/csv' }),
            `vault-codes-${art._id}.csv`
        );
    };

    const codesRef = useRef();

    // The clipboard API only exists on HTTPS pages and localhost. Without it, copy the codes
    // selected in place: the dialog keeps focus inside itself, so they can't be copied from a
    // field added elsewhere.
    const copyBySelecting = () => {
        window.getSelection().selectAllChildren(codesRef.current);
        try {
            return document.execCommand('copy');
        } catch {
            return false;
        }
    };

    const copyAll = async () => {
        let copied;
        try {
            await navigator.clipboard.writeText(codes.join('\n'));
            copied = true;
        } catch {
            copied = copyBySelecting();
        }

        if (copied) {
            toast.success(codes.length === 1 ? 'Code copied' : `${codes.length} codes copied`);
        } else {
            toast.error(
                'Couldn’t copy the codes. They’re selected: press Ctrl+C, or download them.'
            );
        }
    };

    return (
        <Dialog
            isOpen={isOpen}
            isDismissable={false}
            onOpenChange={(open) => !open && onClose()}
            title={`${codes.length} ${codes.length === 1 ? 'code' : 'codes'} for ${art.cardName}`}
            footer={
                <div className='flex w-full flex-wrap justify-end gap-2'>
                    <Button variant='tertiary' onPress={copyAll}>
                        Copy all
                    </Button>
                    <Button variant='tertiary' onPress={downloadCsv}>
                        Download CSV
                    </Button>
                    <Button variant='primary' onPress={onClose}>
                        I have saved them
                    </Button>
                </div>
            }
        >
            <Notice kind='warning'>
                These codes are shown once. Copy or download them now: after you close this, only
                their last four characters can be seen.
            </Notice>
            <pre
                ref={codesRef}
                className='mt-3 max-h-72 overflow-auto rounded bg-well p-3 font-mono text-sm leading-7 text-ink'
            >
                {codes.join('\n')}
            </pre>
        </Dialog>
    );
};

const ArtPreview = ({ art, className }) => (
    <figure className={className}>
        <CardHoverable code={art.cardCode} art={art.publicId} className='shrink-0'>
            <ArtCard art={art} className='max-lg:w-24' />
        </CardHoverable>
        <ArtDetails art={art} />
    </figure>
);

const SendTab = ({ artId, onArtChange }) => {
    const { data: sendable = [], isLoading: isLoadingArts } = useGetAltArtOptionsQuery('active');
    const artItems = useMemo(
        () => sendable.map((item) => ({ id: item._id, label: artLabel(item) })),
        [sendable]
    );
    const { currentData: preview } = useGetAltArtQuery(artId, { skip: !artId });
    const [method, setMethod] = useState('accounts');
    const [usernames, setUsernames] = useState('');
    const [expires, setExpires] = useState('');
    const [note, setNote] = useState('');
    const [count, setCount] = useState('1');
    const [lockedUsername, setLockedUsername] = useState('');
    const [review, setReview] = useState();
    const [codes, setCodes] = useState();
    const reviewModal = useModalState(review);
    const codesModal = useModalState(codes);

    const [previewRecipients, { isLoading: isChecking }] = usePreviewAltArtRecipientsMutation();
    const [sendArt, { isLoading: isSending }] = useSendAltArtMutation();
    const [generateCodes, { isLoading: isGenerating }] = useGenerateAltArtCodesMutation();

    const art = sendable.find((item) => item._id === artId);
    const codeCount = Number(count);
    const countError =
        method === 'codes' &&
        (!Number.isInteger(codeCount) || codeCount < 1 || codeCount > MaxCodes)
            ? `Between 1 and ${MaxCodes}`
            : undefined;

    if (isLoadingArts) {
        return <LoadingSpinner className='py-10' />;
    }

    if (sendable.length === 0) {
        return (
            <p className='py-6 text-center text-sm text-ink-dim'>
                No active arts to send. Create an art and activate it on the Arts tab.
            </p>
        );
    }

    const onReview = async () => {
        try {
            const result = await previewRecipients({
                id: artId,
                usernames: splitUsernames(usernames)
            }).unwrap();
            setReview(result);
        } catch (err) {
            toast.error(failureMessage('check the usernames', err));
        }
    };

    const onSend = async () => {
        try {
            const result = await sendArt({
                id: artId,
                usernames: review.found.map((user) => user.username),
                expiresAt: endOfDayIso(expires),
                note: note.trim()
            }).unwrap();
            const players = (count) => (count === 1 ? '1 player' : `${count} players`);
            const skipped = result.alreadyHave.length;
            toast.success(
                skipped > 0
                    ? `Art sent to ${players(result.sent.length)}. ${players(skipped)} already had it.`
                    : `Art sent to ${players(result.sent.length)}`
            );
            setReview(undefined);
            setUsernames('');
        } catch (err) {
            toast.error(failureMessage('send the art', err));
        }
    };

    const onGenerate = async () => {
        try {
            const result = await generateCodes({
                id: artId,
                count: codeCount,
                expiresAt: endOfDayIso(expires),
                note: note.trim(),
                lockedUsername: codeCount === 1 ? lockedUsername.trim() : ''
            }).unwrap();
            setCodes(result.codes);
            setLockedUsername('');
        } catch (err) {
            toast.error(failureMessage('generate the codes', err));
        }
    };

    const today = new Date().toISOString().slice(0, 10);

    return (
        <div className='grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,42rem)_auto]'>
            <div className='flex min-w-0 flex-col gap-5'>
                <SearchPickerField
                    label='Art (only active arts can be sent)'
                    placeholder='Search cards and occasions'
                    items={artItems}
                    selectedKey={art ? artId : null}
                    onSelectionChange={onArtChange}
                    isRequired
                />
                {art && preview && (
                    <ArtPreview art={preview} className='flex items-start gap-4 lg:hidden' />
                )}
                <RadioField
                    label='Method'
                    orientation='horizontal'
                    value={method}
                    onChange={setMethod}
                    options={[
                        { value: 'accounts', label: 'Add to accounts' },
                        { value: 'codes', label: 'Generate codes' }
                    ]}
                />
                {method === 'accounts' ? (
                    <TextAreaField
                        label='Usernames'
                        description='One per line. Each player is emailed and can redeem it from My Vault.'
                        rows={5}
                        value={usernames}
                        onValueChange={setUsernames}
                    />
                ) : (
                    <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                        <Field
                            label='How many'
                            type='number'
                            min={1}
                            max={MaxCodes}
                            value={count}
                            onValueChange={setCount}
                            errorMessage={countError}
                        />
                        <Field
                            label='Lock to username'
                            description={
                                codeCount === 1
                                    ? 'Optional. Only this player can redeem it.'
                                    : 'Only for a single code'
                            }
                            value={codeCount === 1 ? lockedUsername : ''}
                            onValueChange={setLockedUsername}
                            isDisabled={codeCount !== 1}
                        />
                    </div>
                )}
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                    <Field
                        label='Expires'
                        type='date'
                        min={today}
                        description='Optional. Unredeemed by the end of this day (UTC), it expires.'
                        value={expires}
                        onValueChange={setExpires}
                    />
                    <Field
                        label='Note'
                        description='Optional. Only admins see it.'
                        maxLength={200}
                        value={note}
                        onValueChange={setNote}
                    />
                </div>
                <div className='flex justify-end border-t border-gold-hair pt-4'>
                    {method === 'accounts' ? (
                        <PendingButton
                            variant='primary'
                            isDisabled={!art || splitUsernames(usernames).length === 0}
                            isPending={isChecking}
                            onPress={onReview}
                        >
                            Review and send
                        </PendingButton>
                    ) : (
                        <PendingButton
                            variant='primary'
                            isDisabled={!art || !!countError}
                            isPending={isGenerating}
                            onPress={onGenerate}
                        >
                            Generate
                        </PendingButton>
                    )}
                </div>
                {reviewModal.value && (
                    <Dialog
                        isOpen={reviewModal.isOpen}
                        onOpenChange={(open) => !open && setReview(undefined)}
                        title={`Send ${art?.cardName} · ${art?.occasion}?`}
                        footer={
                            <div className='flex w-full justify-end gap-2'>
                                <Button variant='tertiary' onPress={() => setReview(undefined)}>
                                    Back
                                </Button>
                                <PendingButton
                                    variant='primary'
                                    isDisabled={!review || review.found.length === 0}
                                    isPending={isSending}
                                    onPress={onSend}
                                >
                                    Send to {reviewModal.value.found.length}
                                </PendingButton>
                            </div>
                        }
                    >
                        <div className='flex flex-col gap-3'>
                            <NameList
                                title='Will be sent'
                                names={reviewModal.value.found.map((user) =>
                                    user.verified
                                        ? user.username
                                        : `${user.username} (email not verified)`
                                )}
                            />
                            <NameList
                                title='No account found'
                                names={reviewModal.value.notFound}
                                tone='danger'
                            />
                            <NameList
                                title='Already have it'
                                names={reviewModal.value.alreadyHave}
                            />
                        </div>
                    </Dialog>
                )}
                {codesModal.value && (
                    <CodesResult
                        key={codesModal.key}
                        codes={codesModal.value}
                        art={art}
                        isOpen={codesModal.isOpen}
                        onClose={() => setCodes(undefined)}
                    />
                )}
            </div>
            {art && preview && (
                <ArtPreview
                    art={preview}
                    className='sticky top-4 flex w-56 flex-col gap-3 self-start max-lg:hidden'
                />
            )}
        </div>
    );
};

export default SendTab;
