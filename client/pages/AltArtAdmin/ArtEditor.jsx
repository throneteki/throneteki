import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import classNames from 'classnames';
import { Button, Spinner } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCopy, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import AdminPage from '../AdminPage';
import CardHoverable from '../../Components/Images/CardHoverable';
import Field, { TextAreaField } from '../../Components/Site/Field';
import LoadingSpinner from '../../Components/Site/LoadingSpinner';
import Notice from '../../Components/Site/Notice';
import RadioField from '../../Components/Site/RadioField';
import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';
import EventSelect from '../../Components/Games/EventSelect';
import { ArtDetails } from '../../Components/AltArts/RedeemDialog';
import SearchPickerField from './SearchPickerField';
import { altArtImageSrc, cardImageSrc } from '../../cardImageSrc';
import {
    AltArtImageTypes,
    ArtStatusLabels,
    ImageMessages,
    artCardItems,
    artImageError,
    artImageWarnings,
    artSize,
    cardNameOf,
    cardTypeOf,
    failureMessage,
    isLandscape,
    readArtImage
} from '../../Components/AltArts/altArtFormat';
import {
    useAddAltArtMutation,
    useGetAltArtQuery,
    useGetCardsQuery,
    useGetEventsQuery,
    useSaveAltArtMutation
} from '../../redux/middleware/api';
import { navigate } from '../../redux/reducers/navigation';

const FormId = 'art-form';
const CopiedMs = 2000;
const ListPath = '/admin/alt-arts';

const initialFields = (art) => ({
    cardCode: art?.cardCode ?? null,
    description: art?.description ?? '',
    artist: art?.artist ?? '',
    occasionKind: art?.occasionEventId ? 'event' : 'text',
    occasionEventId: art?.occasionEventId ?? null,
    occasionText: art?.occasionEventId ? '' : (art?.occasionText ?? '')
});

function formError({ fields, image, imageError, previewSrc }) {
    if (!fields.cardCode) {
        return 'Choose a card';
    }

    if (image?.isReading) {
        return 'Processing image…';
    }

    if (imageError) {
        return 'Image cannot be used';
    }

    if (!previewSrc) {
        return 'Choose an image';
    }

    if (fields.occasionKind === 'event' ? !fields.occasionEventId : !fields.occasionText.trim()) {
        return 'Give the occasion';
    }

    return undefined;
}

const CardFrame = ({ landscape, label, children }) => (
    <figure className='flex flex-col items-center gap-1.5'>
        <div
            className={classNames(
                'relative flex items-center justify-center overflow-hidden rounded border border-gold-hair bg-well',
                landscape ? 'aspect-419/304 w-44 sm:w-56' : 'aspect-304/419 w-32 sm:w-40'
            )}
        >
            {children}
        </div>
        <figcaption className='text-xs text-ink-faint'>{label}</figcaption>
    </figure>
);

const Working = ({ label }) => (
    <span className='flex flex-col items-center gap-2 px-2 text-center text-xs text-ink-dim'>
        <Spinner color='current' size='sm' />
        {label}
    </span>
);

const ManualLink = ({ url }) => {
    const input = useRef();

    useEffect(() => {
        input.current?.focus();
        input.current?.select();
    }, []);

    return (
        <label className='flex w-full max-w-72 flex-col gap-1 motion-safe:animate-[link-reveal_240ms_ease-out]'>
            <input
                ref={input}
                readOnly
                value={url}
                aria-label='Image link'
                onFocus={(event) => event.target.select()}
                className='w-full rounded border border-gold-line bg-well px-2 py-1.5 font-mono text-xs text-ink outline-none focus:border-gold'
            />
            <span className='text-center text-xs text-ink-faint'>
                Clipboard copy failed. Manually copy above
            </span>
        </label>
    );
};

const CopyLinkButton = ({ url }) => {
    const [copied, setCopied] = useState(false);
    const [isManual, setIsManual] = useState(false);

    useEffect(() => {
        if (!copied) {
            return;
        }

        const timer = setTimeout(() => setCopied(false), CopiedMs);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success('Image link copied');
        } catch {
            setIsManual(true);
        }
    };

    if (isManual) {
        return <ManualLink url={url} />;
    }

    return (
        <Button size='sm' variant='secondary' onPress={copy}>
            <FontAwesomeIcon
                icon={copied ? faCheck : faCopy}
                className={copied ? 'text-success' : undefined}
            />
            {copied ? 'Copied' : 'Copy image link'}
        </Button>
    );
};

const ArtForm = ({ art, onDone }) => {
    const [fields, setFields] = useState(() => initialFields(art));
    const [image, setImage] = useState();
    const [isDragging, setIsDragging] = useState(false);
    const fileInput = useRef();
    const isReadOnly = !!art && art.status !== 'draft';
    const { data: cards } = useGetCardsQuery({});
    const { data: events } = useGetEventsQuery();
    const [addArt, { isLoading: isAdding }] = useAddAltArtMutation();
    const [saveArt, { isLoading: isSaving }] = useSaveAltArtMutation();
    const isSubmitting = isAdding || isSaving;
    const isUploading = isSubmitting && !!image?.file;

    const cardItems = useMemo(() => artCardItems(cards), [cards]);
    const cardType = cardTypeOf(cards, fields.cardCode);
    const landscape = isLandscape(cardType);
    const size = artSize(cardType);
    const savedImageFits = !!art && isLandscape(art.cardType) === landscape;

    const setField = (name) => (value) => setFields((current) => ({ ...current, [name]: value }));

    useEffect(() => {
        if (!image?.url) {
            return;
        }

        return () => URL.revokeObjectURL(image.url);
    }, [image?.url]);

    const chooseFile = async (file) => {
        if (!file || !fields.cardCode || isReadOnly || isSubmitting) {
            return;
        }

        setImage({ file, isReading: true });
        try {
            const dimensions = await readArtImage(file);
            setImage((current) =>
                current?.file === file
                    ? { file, url: URL.createObjectURL(file), ...dimensions }
                    : current
            );
        } catch (err) {
            setImage((current) =>
                current?.file === file ? { file, error: err.message } : current
            );
        }
    };

    const imageError =
        image?.error ??
        (image?.url && artImageError({ type: image.file.type, ...image })) ??
        (art && !image && !savedImageFits ? ImageMessages.wrongOrientation : undefined);
    const warnings = image?.url && !imageError ? artImageWarnings(image, cardType) : [];
    const previewSrc = image
        ? !imageError && image.url
        : savedImageFits && altArtImageSrc(art.publicId);
    const hoverArt = image ? image.url : art?.publicId;
    const validationError = formError({ fields, image, imageError, previewSrc });
    const canChooseImage = !!fields.cardCode && !isReadOnly && !isSubmitting;

    const onSave = async () => {
        const form = new FormData();
        form.append('cardCode', fields.cardCode);
        form.append('description', fields.description.trim());
        form.append('artist', fields.artist.trim());
        if (fields.occasionKind === 'event') {
            form.append('occasionEventId', fields.occasionEventId);
        } else {
            form.append('occasionText', fields.occasionText.trim());
        }

        if (image?.file) {
            form.append('image', image.file);
        }

        try {
            if (art) {
                await saveArt({ id: art._id, art: form }).unwrap();
            } else {
                await addArt(form).unwrap();
            }

            toast.success(art ? 'Art saved' : 'Art saved as a draft. Activate it to send it.');
            onDone();
        } catch (err) {
            toast.error(failureMessage('save the art', err));
        }
    };

    return (
        <AdminPage
            section='altarts'
            title={
                <span className='inline-flex flex-wrap items-center gap-2'>
                    {!art ? 'New art' : isReadOnly ? 'View art' : 'Edit art'}
                    <Tag>{ArtStatusLabels[art?.status ?? 'draft']}</Tag>
                </span>
            }
            description={
                isReadOnly
                    ? 'This art is locked. Retire it and create a new one to change anything.'
                    : 'The image is uploaded when you save, and resized to the card’s exact shape.'
            }
            actions={
                <Button variant='tertiary' isDisabled={isSubmitting} onPress={onDone}>
                    All alt arts
                </Button>
            }
            footer={
                <div className='flex flex-wrap items-center justify-end gap-2'>
                    {!isReadOnly && validationError && (
                        <span className='w-full text-sm text-ink-faint sm:me-auto sm:w-auto'>
                            {validationError}
                        </span>
                    )}
                    <Button variant='tertiary' isDisabled={isSubmitting} onPress={onDone}>
                        {isReadOnly ? 'Close' : 'Cancel'}
                    </Button>
                    {!isReadOnly && (
                        <PendingButton
                            type='submit'
                            form={FormId}
                            variant='primary'
                            isDisabled={!!validationError}
                            isPending={isSubmitting}
                        >
                            {isUploading ? 'Uploading image…' : art ? 'Save changes' : 'Save draft'}
                        </PendingButton>
                    )}
                </div>
            }
        >
            <form
                id={FormId}
                className='flex flex-col gap-5'
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!isReadOnly && !validationError && !isSubmitting) {
                        onSave();
                    }
                }}
            >
                <div className='grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_auto]'>
                    <div className='flex flex-col gap-4'>
                        <SearchPickerField
                            key={cardItems.length ? 'ready' : 'loading'}
                            label='Card'
                            items={cardItems}
                            placeholder='Type a card name'
                            selectedKey={fields.cardCode}
                            onSelectionChange={setField('cardCode')}
                            isDisabled={isReadOnly || isSubmitting}
                            isRequired
                        />
                        {!isReadOnly && (
                            <div className='flex flex-col gap-1'>
                                <span className='label label--required text-sm text-ink-dim'>
                                    Image
                                </span>
                                <input
                                    ref={fileInput}
                                    type='file'
                                    accept={AltArtImageTypes.join(',')}
                                    hidden
                                    onChange={(event) => {
                                        const file = event.target.files?.[0];
                                        event.target.value = '';
                                        chooseFile(file);
                                    }}
                                />
                                <button
                                    type='button'
                                    disabled={!canChooseImage}
                                    aria-busy={!!image?.isReading}
                                    onClick={() => fileInput.current?.click()}
                                    onDragOver={(event) => {
                                        event.preventDefault();
                                        setIsDragging(canChooseImage);
                                    }}
                                    onDragLeave={() => setIsDragging(false)}
                                    onDrop={(event) => {
                                        event.preventDefault();
                                        setIsDragging(false);
                                        chooseFile(event.dataTransfer.files?.[0]);
                                    }}
                                    className={classNames(
                                        'flex min-h-20 flex-col items-center justify-center gap-1 border border-dashed px-3 py-3 text-center transition-colors',
                                        canChooseImage
                                            ? 'border-gold-line text-ink-dim hover:border-gold hover:text-ink'
                                            : 'cursor-not-allowed border-gold-hair text-ink-faint',
                                        isDragging && 'outline-2 outline-offset-4 outline-gold'
                                    )}
                                >
                                    {image?.isReading ? (
                                        <>
                                            <Spinner color='current' size='sm' />
                                            <span className='text-sm'>
                                                Processing {image.file.name}…
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <span className='text-sm'>
                                                {!fields.cardCode
                                                    ? 'Choose a card first'
                                                    : previewSrc
                                                      ? 'Replace the image: choose one or drop it here'
                                                      : 'Choose an image or drop one here'}
                                            </span>
                                            <span className='text-xs text-ink-faint'>
                                                {image?.width
                                                    ? `${image.file.name}, ${image.width} × ${image.height}`
                                                    : `PNG, JPEG or WebP, up to 15 MB. ${size.width} × ${size.height} or larger, in the same shape.`}
                                            </span>
                                        </>
                                    )}
                                </button>
                                {imageError && (
                                    <span role='alert' className='text-sm text-danger'>
                                        {imageError}
                                    </span>
                                )}
                                {!imageError && warnings.length > 0 && (
                                    <ul
                                        role='status'
                                        className='flex flex-col gap-0.5 text-sm text-warning'
                                    >
                                        {warnings.map((warning) => (
                                            <li
                                                key={warning}
                                                className='flex items-baseline gap-1.5'
                                            >
                                                <FontAwesomeIcon
                                                    icon={faTriangleExclamation}
                                                    className='shrink-0 text-xs'
                                                />
                                                {warning}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {!imageError && warnings.length === 0 && (
                                    <span className='text-sm text-ink-faint'>
                                        Larger is better where the card text is small. Up to{' '}
                                        {size.width * 3} × {size.height * 3} is kept, for the zoomed
                                        card.
                                    </span>
                                )}
                            </div>
                        )}
                        <RadioField
                            label='Occasion'
                            orientation='horizontal'
                            value={fields.occasionKind}
                            isDisabled={isReadOnly || isSubmitting}
                            isRequired
                            onChange={setField('occasionKind')}
                            options={[
                                { value: 'event', label: 'A TiT event' },
                                { value: 'text', label: 'Something else' }
                            ]}
                        />
                        {fields.occasionKind === 'event' ? (
                            <EventSelect
                                aria-label='Event'
                                label={null}
                                placeholder='Choose an event'
                                selected={fields.occasionEventId}
                                onSelected={(event) =>
                                    setField('occasionEventId')(event?._id ?? null)
                                }
                                isDisabled={isReadOnly || isSubmitting}
                                isRequired
                            />
                        ) : (
                            <Field
                                aria-label='Occasion'
                                placeholder='Such as Patreon thank-you, 2026'
                                description='Shown in gold under the card name'
                                maxLength={80}
                                value={fields.occasionText}
                                onValueChange={setField('occasionText')}
                                isDisabled={isReadOnly || isSubmitting}
                                isRequired
                            />
                        )}
                        <TextAreaField
                            label='Description'
                            description='Optional. Tells apart arts from the same occasion, such as the placing they were awarded for (1st place, Top 8).'
                            rows={2}
                            maxLength={140}
                            value={fields.description}
                            onValueChange={setField('description')}
                            isDisabled={isReadOnly || isSubmitting}
                        />
                        <Field
                            label='Artist'
                            description='Optional. Shown as "Art by …"'
                            maxLength={60}
                            value={fields.artist}
                            onValueChange={setField('artist')}
                            isDisabled={isReadOnly || isSubmitting}
                        />
                    </div>
                    <div className='flex flex-col items-center gap-5'>
                        <div className='flex flex-wrap items-start justify-center gap-4'>
                            <CardFrame landscape={landscape} label='Original'>
                                {fields.cardCode ? (
                                    <CardHoverable code={fields.cardCode} className='size-full'>
                                        <img
                                            src={cardImageSrc(fields.cardCode)}
                                            alt=''
                                            className='size-full'
                                        />
                                    </CardHoverable>
                                ) : (
                                    <span className='px-2 text-center text-xs text-ink-faint'>
                                        Choose a card
                                    </span>
                                )}
                            </CardFrame>
                            <CardFrame landscape={landscape} label='Alt art'>
                                {image?.isReading && <Working label='Processing image…' />}
                                {!image?.isReading && previewSrc && (
                                    <CardHoverable
                                        code={fields.cardCode}
                                        art={hoverArt}
                                        className='size-full'
                                    >
                                        <img
                                            src={previewSrc}
                                            alt=''
                                            className={classNames(
                                                'size-full',
                                                isUploading && 'opacity-40'
                                            )}
                                        />
                                    </CardHoverable>
                                )}
                                {!image?.isReading && !previewSrc && (
                                    <span className='px-2 text-center text-xs text-ink-faint'>
                                        Choose an image
                                    </span>
                                )}
                                {isUploading && (
                                    <span className='absolute inset-0 grid place-items-center'>
                                        <Working label='Uploading image…' />
                                    </span>
                                )}
                            </CardFrame>
                        </div>
                        {art &&
                            (art.imageUrl ? (
                                <CopyLinkButton url={art.imageUrl} />
                            ) : (
                                <p className='max-w-72 text-center text-xs text-ink-faint'>
                                    Image storage is not set up on this server, so there is no link
                                    to copy.
                                </p>
                            ))}
                        <figure className='w-full max-w-72 border-t border-gold-hair pt-3'>
                            <figcaption className='mb-1.5 text-xs text-ink-faint'>
                                How players see it
                            </figcaption>
                            <ArtDetails
                                art={{
                                    cardName: cardNameOf(cards, fields.cardCode) ?? 'Card name',
                                    occasion:
                                        (fields.occasionKind === 'event'
                                            ? events?.find(
                                                  (event) => event._id === fields.occasionEventId
                                              )?.name
                                            : fields.occasionText.trim()) || 'Occasion',
                                    description: fields.description.trim(),
                                    artist: fields.artist.trim()
                                }}
                            />
                        </figure>
                    </div>
                </div>
            </form>
        </AdminPage>
    );
};

const ArtEditor = ({ artId }) => {
    const dispatch = useDispatch();
    const backToList = useCallback(() => dispatch(navigate(ListPath)), [dispatch]);
    const { data: art, isLoading, error } = useGetAltArtQuery(artId, { skip: !artId });

    if (isLoading || error || (artId && !art)) {
        return (
            <AdminPage
                section='altarts'
                title='Alt art'
                actions={
                    <Button variant='tertiary' onPress={backToList}>
                        All alt arts
                    </Button>
                }
            >
                {isLoading ? (
                    <LoadingSpinner className='py-10' />
                ) : (
                    <Notice kind='error'>
                        {error?.data?.message || 'The alt art could not be loaded.'}
                    </Notice>
                )}
            </AdminPage>
        );
    }

    return <ArtForm key={art?._id ?? 'new'} art={art} onDone={backToList} />;
};

export default ArtEditor;
