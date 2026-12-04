import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { Button, Spinner } from '@heroui/react';
import { toast } from 'react-toastify';

import CardHoverable from '../../Components/Images/CardHoverable';
import Field, { TextAreaField } from '../../Components/Site/Field';
import Group from '../../Components/Site/Group';
import RadioField from '../../Components/Site/RadioField';
import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';
import EventSelect from '../../Components/Games/EventSelect';
import { ArtDetails } from '../../Components/Vault/RedeemDialog';
import SearchPickerField from './SearchPickerField';
import { cardImageSrc } from '../../cardImageSrc';
import {
    ArtStatusLabels,
    artCardItems,
    cardNameOf,
    cardTypeOf,
    errorMessage,
    failureMessage,
    isLandscape
} from '../../Components/Vault/vaultFormat';
import {
    useAddAltArtMutation,
    useGetCardsQuery,
    useGetEventsQuery,
    usePreviewAltArtImageMutation,
    useSaveAltArtMutation
} from '../../redux/middleware/api';

const PreviewDelayMs = 600;

const initialFields = (art) => ({
    cardCode: art?.cardCode ?? null,
    sourceUrl: art?.sourceUrl ?? '',
    description: art?.description ?? '',
    artist: art?.artist ?? '',
    occasionKind: art?.occasionEventId ? 'event' : 'text',
    occasionEventId: art?.occasionEventId ?? null,
    occasionText: art?.occasionEventId ? '' : (art?.occasionText ?? '')
});

const CardFrame = ({ landscape, label, children }) => (
    <figure className='flex flex-col items-center gap-1.5'>
        <div
            className={classNames(
                'flex items-center justify-center overflow-hidden rounded border border-gold-hair bg-well',
                landscape ? 'aspect-419/304 w-44 sm:w-56' : 'aspect-304/419 w-32 sm:w-40'
            )}
        >
            {children}
        </div>
        <figcaption className='text-xs text-ink-faint'>{label}</figcaption>
    </figure>
);

const ArtEditor = ({ art, onDone }) => {
    const [fields, setFields] = useState(() => initialFields(art));
    const [preview, setPreview] = useState({
        state: art ? 'ready' : 'empty',
        image: art ? `/img/alt-arts/${art.publicId}.png` : undefined
    });
    const { data: cards } = useGetCardsQuery({});
    const { data: events } = useGetEventsQuery();
    const [previewImage] = usePreviewAltArtImageMutation();
    const [addArt, { isLoading: isAdding }] = useAddAltArtMutation();
    const [saveArt, { isLoading: isSaving }] = useSaveAltArtMutation();
    const isSubmitting = isAdding || isSaving;

    const cardItems = useMemo(() => artCardItems(cards), [cards]);
    const cardType = cardTypeOf(cards, fields.cardCode);
    const landscape = isLandscape(cardType);
    const isLocked = art && (art.sent ?? 0) > 0;

    const setField = (name) => (value) => setFields((current) => ({ ...current, [name]: value }));

    const imageKey = `${fields.cardCode}|${fields.sourceUrl.trim()}`;
    const savedKey = art ? `${art.cardCode}|${art.sourceUrl}` : undefined;

    useEffect(() => {
        const url = fields.sourceUrl.trim();
        if (!fields.cardCode || !url) {
            setPreview({ state: 'empty' });
            return;
        }

        if (imageKey === savedKey) {
            setPreview({ state: 'ready', image: `/img/alt-arts/${art.publicId}.png` });
            return;
        }

        let cancelled = false;
        setPreview({ state: 'loading' });
        const timer = setTimeout(async () => {
            try {
                const result = await previewImage({ url, cardCode: fields.cardCode }).unwrap();
                if (!cancelled) {
                    setPreview({ state: 'ready', image: result.image });
                }
            } catch (err) {
                if (!cancelled) {
                    setPreview({
                        state: 'error',
                        error: errorMessage(err, 'Couldn’t load that image')
                    });
                }
            }
        }, PreviewDelayMs);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
        // The preview only depends on the card and the address
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [imageKey]);

    const validationError = useMemo(() => {
        if (!fields.cardCode) {
            return 'Choose a card';
        }

        if (!fields.sourceUrl.trim()) {
            return 'Enter the image URL';
        }

        if (preview.state === 'loading') {
            return 'Loading the image…';
        }

        if (preview.state !== 'ready') {
            return 'The image needs to load before saving';
        }

        if (
            fields.occasionKind === 'event' ? !fields.occasionEventId : !fields.occasionText.trim()
        ) {
            return 'Give the occasion';
        }

        return undefined;
    }, [fields, preview.state]);

    const onSave = async () => {
        const body = {
            cardCode: fields.cardCode,
            sourceUrl: fields.sourceUrl.trim(),
            description: fields.description.trim(),
            artist: fields.artist.trim(),
            occasionEventId: fields.occasionKind === 'event' ? fields.occasionEventId : null,
            occasionText: fields.occasionKind === 'text' ? fields.occasionText.trim() : null
        };

        try {
            if (art) {
                await saveArt({ id: art._id, art: body }).unwrap();
            } else {
                await addArt(body).unwrap();
            }

            toast.success(art ? 'Art saved' : 'Art saved as a draft. Activate it to send it.');
            onDone();
        } catch (err) {
            toast.error(failureMessage('save the art', err));
        }
    };

    return (
        <Group
            title={
                <span className='inline-flex flex-wrap items-center gap-2'>
                    {art ? 'Edit art' : 'New art'}
                    <Tag>{ArtStatusLabels[art?.status ?? 'draft']}</Tag>
                </span>
            }
            description='The image is downloaded when you save, and cropped from the centre to card size.'
        >
            <form
                className='flex flex-col gap-5 border border-gold-line bg-well px-4 py-4 sm:px-5'
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!validationError && !isSubmitting) {
                        onSave();
                    }
                }}
            >
                <div className='grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_auto]'>
                    <div className='flex flex-col gap-4'>
                        {isLocked ? (
                            <Field
                                label='Card'
                                description="The card can't change once the art has been sent"
                                value={
                                    cardItems.find((item) => item.id === fields.cardCode)?.label ??
                                    ''
                                }
                                isReadOnly
                            />
                        ) : (
                            <SearchPickerField
                                key={cardItems.length ? 'ready' : 'loading'}
                                label='Card'
                                items={cardItems}
                                placeholder='Type a card name'
                                selectedKey={fields.cardCode}
                                onSelectionChange={setField('cardCode')}
                                isRequired
                            />
                        )}
                        <Field
                            label='Image URL'
                            type='url'
                            placeholder='https://'
                            description={
                                fields.cardCode
                                    ? 'A PNG or JPEG, up to 15 MB. It previews here before you save.'
                                    : 'Choose a card first'
                            }
                            value={fields.sourceUrl}
                            onValueChange={setField('sourceUrl')}
                            isDisabled={!fields.cardCode}
                            errorMessage={preview.state === 'error' ? preview.error : undefined}
                            isRequired
                        />
                        <RadioField
                            label='Occasion'
                            orientation='horizontal'
                            value={fields.occasionKind}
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
                                isRequired
                            />
                        )}
                        <TextAreaField
                            label='Description'
                            description='Optional. A line under the occasion, such as the story behind the art.'
                            rows={2}
                            maxLength={140}
                            value={fields.description}
                            onValueChange={setField('description')}
                        />
                        <Field
                            label='Artist'
                            description='Optional. Shown as "Art by …"'
                            maxLength={60}
                            value={fields.artist}
                            onValueChange={setField('artist')}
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
                                            className='size-full object-cover'
                                        />
                                    </CardHoverable>
                                ) : (
                                    <span className='px-2 text-center text-xs text-ink-faint'>
                                        Choose a card
                                    </span>
                                )}
                            </CardFrame>
                            <CardFrame landscape={landscape} label='Alt art'>
                                {preview.state === 'loading' && (
                                    <Spinner color='current' size='sm' />
                                )}
                                {preview.state === 'ready' && (
                                    <CardHoverable
                                        code={fields.cardCode}
                                        art={preview.image}
                                        className='size-full'
                                    >
                                        <img
                                            src={preview.image}
                                            alt=''
                                            className='size-full object-cover'
                                        />
                                    </CardHoverable>
                                )}
                                {preview.state === 'error' && (
                                    <span className='px-2 text-center text-xs text-danger'>
                                        {preview.error}
                                    </span>
                                )}
                                {preview.state === 'empty' && (
                                    <span className='px-2 text-center text-xs text-ink-faint'>
                                        Enter an image URL
                                    </span>
                                )}
                            </CardFrame>
                        </div>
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
                <div className='flex flex-wrap items-center justify-end gap-2 border-t border-gold-hair pt-4'>
                    {validationError && (
                        <span className='w-full text-sm text-ink-faint sm:me-auto sm:w-auto'>
                            {validationError}
                        </span>
                    )}
                    <Button variant='tertiary' isDisabled={isSubmitting} onPress={onDone}>
                        Cancel
                    </Button>
                    <PendingButton
                        type='submit'
                        variant='primary'
                        isDisabled={!!validationError}
                        isPending={isSubmitting}
                    >
                        {art ? 'Save changes' : 'Save draft'}
                    </PendingButton>
                </div>
            </form>
        </Group>
    );
};

export default ArtEditor;
