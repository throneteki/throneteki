import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { cardImageSrc } from '../../cardImageSrc';
import { Constants } from '../../constants';
import CardFallback, { slowWatermark } from './CardFallback';
import CardSkeleton, { skeletonKind } from './CardSkeleton';
import { useShownArt } from '../AltArts/useShowAltArts';

const slowImageMs = 5000;
// Keep in step with the fallback's duration-300
const fallbackFadeMs = 300;

// Images that have loaded on this page. The browser has them, but may still check with the server (Firefox, where they
// are sent no-cache) or decode them before a new copy is drawn, which must not bring the placeholder back.
const loadedImages = new Set();
const failedArts = new Set();
// Images that have been slow on this page, so another copy (a card's hover, or the card in a new place) shows its
// preview at once rather than waiting out the delay again
const slowImages = new Set();

const CardFace = ({
    code,
    art,
    full = false,
    type,
    orientation,
    className,
    disableSkeleton = false,
    onLoad,
    onError,
    onSlow
}) => {
    const shownArt = useShownArt(art);
    const [, setArtFailures] = useState(0);
    const altSrc =
        shownArt && !failedArts.has(shownArt) ? cardImageSrc(code, shownArt, { full }) : undefined;
    const src = altSrc || cardImageSrc(code);
    const imageRef = useRef(null);
    const known = (image) => (loadedImages.has(image) ? 'loaded' : 'loading');
    const [status, setStatus] = useState(() => ({ src, value: known(src) }));
    const current = status.src === src ? status.value : known(src);
    const ready = current === 'loaded';
    const failed = current === 'error';
    const [slowSrc, setSlowSrc] = useState(null);
    const turnedSlow = slowSrc === src;
    const slow =
        !ready && !failed && (turnedSlow || slowImages.has(src)) && !code?.startsWith('cardback');
    const fades = failed || turnedSlow;

    const [coveredSrc, setCoveredSrc] = useState(null);
    const covered = coveredSrc === src;

    useEffect(() => {
        if (!slow && !failed) {
            return;
        }
        const timer = setTimeout(() => setCoveredSrc(src), fallbackFadeMs);
        return () => clearTimeout(timer);
    }, [src, slow, failed]);

    useEffect(() => {
        if (slow) {
            onSlow?.();
        }
    }, [slow, onSlow]);

    useEffect(() => {
        if (ready || failed || slow) {
            return;
        }
        const timer = setTimeout(() => {
            slowImages.add(src);
            setSlowSrc(src);
        }, slowImageMs);
        return () => clearTimeout(timer);
    }, [src, ready, failed, slow]);

    // An image the browser already has is complete before its load event, so it shows at once with no placeholder
    useLayoutEffect(() => {
        const image = imageRef.current;
        if (loadedImages.has(src) || (image?.complete && image.naturalWidth > 0)) {
            setStatus({ src, value: 'loaded' });
        }
    }, [src]);

    const skeleton = !disableSkeleton && (
        <CardSkeleton
            kind={skeletonKind(code, type, orientation, !!Constants.FactionsImagePaths[code])}
            orientation={orientation}
        />
    );

    return (
        <div data-card-face='' className='absolute inset-0 overflow-hidden rounded-[inherit]'>
            {!ready && (fades ? !covered : !slow) && skeleton}
            {(failed || slow) && (
                <div
                    className={classNames(
                        'absolute inset-0',
                        fades &&
                            'transition-opacity duration-300 starting:opacity-0 motion-reduce:transition-none in-data-[motion=off]:transition-none'
                    )}
                >
                    <CardFallback
                        code={code}
                        orientation={orientation}
                        watermark={failed ? undefined : slowWatermark}
                        loading={skeleton}
                    />
                </div>
            )}
            <img
                ref={imageRef}
                src={src}
                alt=''
                draggable={false}
                decoding={ready ? 'sync' : 'async'}
                className={classNames(
                    'absolute left-0 top-0 h-full w-full pointer-events-none select-none',
                    { hidden: failed },
                    className
                )}
                onLoad={(event) => {
                    loadedImages.add(src);
                    slowImages.delete(src);
                    setStatus({ src, value: 'loaded' });
                    onLoad && onLoad(event);
                }}
                onError={(event) => {
                    loadedImages.delete(src);
                    if (altSrc) {
                        failedArts.add(shownArt);
                        setArtFailures((count) => count + 1);
                        return;
                    }

                    setStatus({ src, value: 'error' });
                    onError && onError(event);
                }}
            />
        </div>
    );
};

export default CardFace;
