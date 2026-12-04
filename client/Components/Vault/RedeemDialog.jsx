import React, { useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { toast } from 'react-toastify';

import Dialog from '../Site/Dialog';
import Field from '../Site/Field';
import PendingButton from '../Site/PendingButton';
import { errorMessage, failureMessage, formatDay, isLandscape } from './vaultFormat';
import { altArtImageSrc } from './useVault';
import {
    useRedeemAltArtCodeMutation,
    useRedeemAltArtGrantMutation
} from '../../redux/middleware/api';

export const ArtCard = ({ art, className }) => (
    <img
        src={altArtImageSrc(art.publicId)}
        alt={`Alternate art for ${art.cardName}`}
        className={classNames(
            'shrink-0 rounded-md border border-gold-line object-cover shadow-lg',
            isLandscape(art.cardType) ? 'aspect-419/304 w-48' : 'aspect-304/419 w-36',
            className
        )}
    />
);

export const ArtDetails = ({ art, className }) => (
    <div className={classNames('min-w-0 text-sm', className)}>
        <p className='font-display text-lg font-semibold text-ink'>{art.cardName}</p>
        {art.occasion && <p className='text-gold'>{art.occasion}</p>}
        {art.description && <p className='mt-1 text-ink-dim'>{art.description}</p>}
        {art.artist && <p className='mt-1 text-ink-faint'>Art by {art.artist}</p>}
        {art.expiresAt && (
            <p className='mt-2 text-ink-faint'>Redeem by {formatDay(art.expiresAt)}</p>
        )}
    </div>
);

// mode 'pending' walks through waiting arts one at a time; mode 'code' asks for a code
const RedeemDialog = ({ mode, isOpen, pending = [], username, onLater, onClose }) => {
    const [code, setCode] = useState('');
    const [redeemed, setRedeemed] = useState();
    const [redeemGrant, { isLoading: isRedeemingGrant }] = useRedeemAltArtGrantMutation();
    const [redeemCode, { isLoading: isRedeemingCode, error: codeError, reset }] =
        useRedeemAltArtCodeMutation();

    const current = mode === 'pending' && !redeemed ? pending[0] : undefined;

    const onRedeemGrant = async () => {
        try {
            setRedeemed(await redeemGrant({ username, id: current._id }).unwrap());
        } catch (err) {
            toast.error(failureMessage('redeem the art', err));
        }
    };

    const onRedeemCode = async () => {
        try {
            setRedeemed(await redeemCode({ username, code: code.trim() }).unwrap());
            setCode('');
        } catch {
            // Shown under the field
        }
    };

    const onNext = () => {
        if (mode !== 'pending' || pending.length === 0) {
            onClose();
        } else {
            setRedeemed(undefined);
        }
    };

    if (mode === 'pending' && !redeemed && !current) {
        return null;
    }

    let title;
    let body;
    let footer;

    if (redeemed) {
        title = 'Added to My Vault';
        body = (
            <div className='flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left'>
                <ArtCard
                    art={redeemed}
                    className='motion-safe:animate-[vault-reveal_400ms_ease-out]'
                />
                <div>
                    <ArtDetails art={redeemed} />
                    <p className='mt-3 text-sm text-ink-dim'>
                        {redeemed.inUse
                            ? 'It’s in use now, in every deck, from your next game.'
                            : 'You already use another art for this card. Switch in My Vault.'}
                    </p>
                </div>
            </div>
        );
        footer = (
            <Button variant='primary' onPress={onNext}>
                {mode === 'pending' && pending.length > 0 ? 'Next' : 'Done'}
            </Button>
        );
    } else if (mode === 'pending') {
        title =
            pending.length > 1
                ? `You've received ${pending.length} alt arts`
                : "You've received an alt art";
        body = (
            <div className='flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left'>
                <ArtCard art={current} />
                <ArtDetails art={current} />
            </div>
        );
        footer = (
            <>
                <Button variant='tertiary' onPress={onLater}>
                    Later
                </Button>
                <PendingButton
                    variant='primary'
                    isPending={isRedeemingGrant}
                    onPress={onRedeemGrant}
                >
                    Redeem
                </PendingButton>
            </>
        );
    } else {
        title = 'Redeem a code';
        body = (
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    if (code.trim()) {
                        onRedeemCode();
                    }
                }}
            >
                <Field
                    label='Code'
                    placeholder='XXXXX-XXXXX-XXXXX-XXXXX'
                    autoComplete='off'
                    autoCapitalize='characters'
                    spellCheck={false}
                    inputClassName='font-mono tracking-wider'
                    value={code}
                    onValueChange={(value) => {
                        setCode(value);
                        reset();
                    }}
                    errorMessage={codeError ? errorMessage(codeError, 'Code not valid') : undefined}
                    autoFocus
                />
            </form>
        );
        footer = (
            <>
                <Button variant='tertiary' onPress={onClose}>
                    Cancel
                </Button>
                <PendingButton
                    variant='primary'
                    isDisabled={!code.trim()}
                    isPending={isRedeemingCode}
                    onPress={onRedeemCode}
                >
                    Redeem
                </PendingButton>
            </>
        );
    }

    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={(open) =>
                !open && (mode === 'pending' && !redeemed ? onLater() : onClose())
            }
            title={title}
            footer={<div className='flex w-full justify-end gap-2'>{footer}</div>}
        >
            {body}
        </Dialog>
    );
};

export default RedeemDialog;
