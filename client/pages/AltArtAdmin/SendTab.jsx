import React, { useMemo, useState } from 'react';
import classNames from 'classnames';
import { RadioGroup, Tooltip } from '@heroui/react';
import { toast } from 'react-toastify';

import ConfirmDialog from '../../Components/Site/ConfirmDialog';
import Field from '../../Components/Site/Field';
import PendingButton from '../../Components/Site/PendingButton';
import { RadioOption } from '../../Components/Site/RadioField';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import { artLabel, endOfDayIso, failureMessage } from '../../Components/AltArts/altArtFormat';
import CardHoverable from '../../Components/Images/CardHoverable';
import { ArtCard, ArtDetails } from '../../Components/AltArts/RedeemDialog';
import AccountList from './AccountList';
import SearchPickerField from './SearchPickerField';
import {
    useGenerateAltArtCodesMutation,
    useGetAltArtOptionsQuery,
    useGetAltArtQuery,
    useSendAltArtMutation
} from '../../redux/middleware/api';

const MaxCodes = 500;

const MethodTile = ({ value, title, description, isDisabled, disabledReason, isSelected }) => {
    const [isOpen, setIsOpen] = useState(false);

    const tile = (
        <RadioOption
            value={value}
            isDisabled={isDisabled}
            className={classNames(
                'w-full border px-3.5 py-3 transition-colors duration-150',
                isDisabled && 'cursor-not-allowed',
                isSelected ? 'border-gold-line bg-accent/8' : 'border-gold-hair',
                !isDisabled && !isSelected && 'hover:border-gold-line'
            )}
            contentClassName={isDisabled ? 'items-start gap-3' : 'items-start gap-3 cursor-pointer'}
        >
            <span className='flex flex-col gap-0.5'>
                <span className='text-ink'>{title}</span>
                <span className='text-sm text-ink-faint'>{description}</span>
            </span>
        </RadioOption>
    );

    if (!isDisabled) {
        return tile;
    }

    return (
        <Tooltip delay={0} closeDelay={100} isOpen={isOpen} onOpenChange={setIsOpen}>
            <Tooltip.Trigger
                className='block cursor-not-allowed'
                onPointerEnter={() => setIsOpen(true)}
                onPointerLeave={() => setIsOpen(false)}
            >
                {tile}
            </Tooltip.Trigger>
            <Tooltip.Content showArrow>{disabledReason}</Tooltip.Content>
        </Tooltip>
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

const SendTab = ({ artId, onArtChange, canAddAccounts, onCodes }) => {
    const { data: sendable = [], isLoading: isLoadingArts } = useGetAltArtOptionsQuery('active');
    const artItems = useMemo(
        () => sendable.map((item) => ({ id: item._id, label: artLabel(item) })),
        [sendable]
    );
    const { currentData: preview } = useGetAltArtQuery(artId, { skip: !artId });
    const [method, setMethod] = useState(canAddAccounts ? 'accounts' : 'codes');
    const [accounts, setAccounts] = useState([]);
    const [expires, setExpires] = useState('');
    const [note, setNote] = useState('');
    const [count, setCount] = useState('1');
    const [lockedUsername, setLockedUsername] = useState('');
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);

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

    const onSend = async () => {
        try {
            const result = await sendArt({
                id: artId,
                usernames: accounts.map((account) => account.username),
                expiresAt: endOfDayIso(expires),
                note: note.trim()
            }).unwrap();
            const players = (total) => (total === 1 ? '1 player' : `${total} players`);
            const skipped = result.alreadyHave.length;
            toast.success(
                skipped > 0
                    ? `Art sent to ${players(result.sent.length)}. ${players(skipped)} already had it.`
                    : `Art sent to ${players(result.sent.length)}`
            );
            setAccounts([]);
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
            setLockedUsername('');
            onCodes({ codes: result.codes, art });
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
                <RadioGroup
                    aria-label='Method'
                    value={method}
                    onChange={setMethod}
                    className='grid grid-cols-1 gap-2 sm:grid-cols-2'
                >
                    <MethodTile
                        value='accounts'
                        title='Add to accounts'
                        description='Each player is emailed and redeems it in Alt Arts.'
                        isDisabled={!canAddAccounts}
                        disabledReason='You need permission to manage users to look up accounts. Generate codes instead.'
                        isSelected={method === 'accounts'}
                    />
                    <MethodTile
                        value='codes'
                        title='Generate codes'
                        description='Single-use codes to hand out yourself.'
                        isSelected={method === 'codes'}
                    />
                </RadioGroup>
                {method === 'accounts' ? (
                    <AccountList artId={artId} accounts={accounts} onChange={setAccounts} />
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
                            isDisabled={!art || accounts.length === 0}
                            isPending={isSending}
                            onPress={() => setIsConfirmOpen(true)}
                        >
                            Send to {accounts.length || ''}{' '}
                            {accounts.length === 1 ? 'account' : 'accounts'}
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
            </div>
            {art && preview && (
                <ArtPreview
                    art={preview}
                    className='sticky top-4 flex w-56 flex-col gap-3 self-start max-lg:hidden'
                />
            )}
            <ConfirmDialog
                isOpen={isConfirmOpen}
                title={`Send ${art?.cardName} · ${art?.occasion}?`}
                message={`${accounts.length} ${accounts.length === 1 ? 'player is' : 'players are'} emailed and can redeem it in Alt Arts.`}
                okLabel='Send'
                cancelLabel='Back'
                onOpenChange={setIsConfirmOpen}
                onCancel={() => setIsConfirmOpen(false)}
                onOk={() => {
                    setIsConfirmOpen(false);
                    onSend();
                }}
            />
        </div>
    );
};

export default SendTab;
