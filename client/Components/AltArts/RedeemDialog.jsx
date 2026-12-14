import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { toast } from 'react-toastify';

import Dialog from '../Site/Dialog';
import Field from '../Site/Field';
import PendingButton from '../Site/PendingButton';
import { errorMessage, failureMessage, formatDay, isLandscape } from './altArtFormat';
import { altArtImageSrc } from '../../cardImageSrc';
import {
    useRedeemAltArtCodeMutation,
    useRedeemAltArtGrantMutation,
    useSetAltArtInUseMutation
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
        {art.message && <p className='mt-3 whitespace-pre-line text-ink italic'>“{art.message}”</p>}
        {art.expiresAt && (
            <p className='mt-2 text-ink-faint'>Redeem by {formatDay(art.expiresAt)}</p>
        )}
    </div>
);

// mode 'pending' walks through waiting arts one at a time; mode 'code' asks for a code. The mock
// page passes redeemGrant and setArtInUse to work without a server; isPreview redeems nothing.
const RedeemDialog = ({
    mode,
    isOpen,
    pending = [],
    owned = [],
    username,
    redeemGrant: redeemGrantOverride,
    setArtInUse,
    isPreview,
    onLater,
    onClose
}) => {
    const [isChoosing, setIsChoosing] = useState(false);
    const [setInUse] = useSetAltArtInUseMutation();
    const [queue, setQueue] = useState(pending);
    const [position, setPosition] = useState(0);
    const [code, setCode] = useState('');
    const [redeemed, setRedeemed] = useState();
    const [redeemGrant, { isLoading: isRedeemingGrant }] = useRedeemAltArtGrantMutation();
    const [redeemCode, { isLoading: isRedeemingCode, error: codeError, reset }] =
        useRedeemAltArtCodeMutation();

    const [wasOpen, setWasOpen] = useState(isOpen);

    // reset changes with every request, so the effect has to follow isOpen alone or it would
    // clear a code's error as soon as it appears
    const resetRef = useRef(reset);
    useEffect(() => {
        resetRef.current = reset;
    });
    useEffect(() => {
        if (isOpen) {
            resetRef.current();
        }
    }, [isOpen]);

    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setCode('');
            setRedeemed(undefined);
            setQueue(pending);
            setPosition(0);
        }
    }

    const current = mode === 'pending' && !redeemed ? queue[position] : undefined;
    const hasMore = mode === 'pending' && position + 1 < queue.length;
    const counter = mode === 'pending' && queue.length > 1 && (
        <span className='text-ink-faint'>
            {' '}
            ({position + 1}/{queue.length})
        </span>
    );

    const advance = () => {
        if (hasMore) {
            setPosition(position + 1);
            setRedeemed(undefined);
        } else {
            onClose();
        }
    };

    const onRedeemGrant = async () => {
        if (isPreview) {
            onClose();
            return;
        }

        try {
            setRedeemed(
                redeemGrantOverride
                    ? await redeemGrantOverride(current._id)
                    : await redeemGrant({ username, id: current._id }).unwrap()
            );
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

    const hadOtherArt =
        redeemed &&
        owned.some((art) => art.cardCode === redeemed.cardCode && art._id !== redeemed._id);

    // A first redeem puts the art in use, so keeping the original means turning it off again
    const choose = async (useArt) => {
        if (useArt === !redeemed.inUse) {
            setIsChoosing(true);
            try {
                const grantId = useArt ? redeemed._id : null;
                if (setArtInUse) {
                    await setArtInUse(redeemed.cardCode, grantId);
                } else {
                    await setInUse({ username, cardCode: redeemed.cardCode, grantId }).unwrap();
                }
            } catch (err) {
                toast.error(failureMessage('change the art', err));
                return;
            } finally {
                setIsChoosing(false);
            }
        }

        advance();
    };

    const dismiss = () => (mode === 'pending' && (!redeemed || hasMore) ? onLater() : onClose());

    if (mode === 'pending' && !redeemed && !current) {
        return null;
    }

    let title;
    let body;
    let footer;

    if (redeemed) {
        title = <>Added to Alt Arts{counter}</>;
        body = (
            <div className='flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left'>
                <ArtCard
                    art={redeemed}
                    className='motion-safe:animate-[alt-art-reveal_400ms_ease-out]'
                />
                <div>
                    <ArtDetails art={redeemed} />
                    <p className='mt-3 text-sm text-ink-dim'>
                        {hadOtherArt
                            ? 'Keep what you use for this card now, or switch to this art.'
                            : 'Keep the original card, or use this art in every deck.'}
                    </p>
                </div>
            </div>
        );
        footer = (
            <>
                <Button variant='tertiary' isDisabled={isChoosing} onPress={() => choose(false)}>
                    {hadOtherArt ? 'Keep current' : 'Keep original'}
                </Button>
                <PendingButton
                    variant='primary'
                    isPending={isChoosing}
                    onPress={() => choose(true)}
                >
                    Use this art
                </PendingButton>
            </>
        );
    } else if (mode === 'pending') {
        title = <>You&apos;ve received an alt art{counter}</>;
        body = (
            <div className='flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left'>
                <ArtCard art={current} />
                <ArtDetails art={current} />
            </div>
        );
        footer = (
            <>
                <Button variant='tertiary' onPress={hasMore ? advance : onLater}>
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
            onOpenChange={(open) => !open && dismiss()}
            title={title}
            footer={<div className='flex w-full flex-wrap justify-end gap-2'>{footer}</div>}
        >
            {body}
        </Dialog>
    );
};

export default RedeemDialog;
