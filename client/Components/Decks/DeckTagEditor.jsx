import React, { useRef, useState } from 'react';
import { Button, Input, Popover } from '@heroui/react';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import DeckTag, { TagColours, TagDot } from './DeckTag';
import {
    useAddDeckTagMutation,
    useGetDeckTagsQuery,
    useRemoveDeckTagMutation,
    useSetDeckTagColourMutation
} from '../../redux/middleware/api';

// Must stay in step with MaxTagNameLength and MaxTagsPerDeck in server/services/DeckTagService.js
const MaxTagNameLength = 24;
const MaxTagsPerDeck = 10;

const ColourNames = {
    red: 'Red',
    orange: 'Orange',
    yellow: 'Yellow',
    green: 'Green',
    teal: 'Teal',
    blue: 'Blue',
    purple: 'Purple',
    pink: 'Pink'
};

const DeckTagMenu = ({ deckId, tag, isBusy, run }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [removeDeckTag] = useRemoveDeckTagMutation();
    const [setDeckTagColour] = useSetDeckTagColourMutation();

    return (
        <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
            <Popover.Trigger
                aria-label={`Edit tag ${tag.name}`}
                className='max-w-full cursor-pointer hover:*:border-gold-line'
            >
                <DeckTag tag={tag} className='py-0.5 text-sm' />
            </Popover.Trigger>
            <Popover.Content placement='bottom start' className='p-2'>
                <Popover.Dialog aria-label={`Tag ${tag.name}`} className='flex flex-col gap-2'>
                    <div className='grid grid-cols-4 gap-1' role='group' aria-label='Tag colour'>
                        {Object.keys(TagColours).map((colour) => (
                            <button
                                key={colour}
                                type='button'
                                disabled={isBusy}
                                aria-label={ColourNames[colour]}
                                aria-pressed={tag.colour === colour}
                                title={ColourNames[colour]}
                                className={classNames(
                                    'grid size-8 place-items-center rounded hover:bg-quiet disabled:opacity-60',
                                    { 'ring-1 ring-gold': tag.colour === colour }
                                )}
                                onClick={() =>
                                    run(() => setDeckTagColour({ tagId: tag.id, colour }))
                                }
                            >
                                <TagDot colour={colour} className='size-4' />
                            </button>
                        ))}
                    </div>
                    <Button
                        size='sm'
                        variant='ghost'
                        className='text-danger'
                        isDisabled={isBusy}
                        onPress={() => {
                            setIsOpen(false);
                            run(() => removeDeckTag({ deckId, tagId: tag.id }));
                        }}
                    >
                        <FontAwesomeIcon icon={faXmark} />
                        Remove from deck
                    </Button>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
};

const AddDeckTag = ({ deckId, deckTags, isBusy, run }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [name, setName] = useState('');
    const { data: userTags = [] } = useGetDeckTagsQuery();
    const [addDeckTag] = useAddDeckTagMutation();

    const trimmed = name.trim();
    const query = trimmed.toLowerCase();
    const onDeck = new Set(deckTags.map((tag) => tag.id));
    const matches = userTags.filter(
        (tag) => !onDeck.has(tag.id) && tag.name.toLowerCase().includes(query)
    );
    const exists = userTags.some((tag) => tag.name.toLowerCase() === query);

    const add = async (tagName) => {
        if (!tagName) {
            return;
        }

        if (await run(() => addDeckTag({ deckId, name: tagName }))) {
            setName('');
            setIsOpen(false);
        }
    };

    return (
        <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
            <Button size='sm' variant='ghost' className='h-7 text-ink-dim'>
                <FontAwesomeIcon icon={faPlus} />
                Tag
            </Button>
            <Popover.Content placement='bottom start' className='w-64 p-2'>
                <Popover.Dialog aria-label='Add a tag' className='flex flex-col gap-2'>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            add(trimmed);
                        }}
                    >
                        <Input
                            autoFocus
                            aria-label='Tag name'
                            placeholder='Find or create a tag'
                            maxLength={MaxTagNameLength}
                            className='w-full'
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                        />
                    </form>
                    <div className='flex max-h-56 flex-col gap-0.5 overflow-y-auto'>
                        {matches.map((tag) => (
                            <button
                                key={tag.id}
                                type='button'
                                disabled={isBusy}
                                className='flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-ink-dim hover:bg-quiet'
                                onClick={() => add(tag.name)}
                            >
                                <TagDot colour={tag.colour} />
                                <span className='truncate'>{tag.name}</span>
                            </button>
                        ))}
                        {trimmed && !exists && (
                            <button
                                type='button'
                                disabled={isBusy}
                                className='flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-ink hover:bg-quiet'
                                onClick={() => add(trimmed)}
                            >
                                <FontAwesomeIcon icon={faPlus} className='text-ink-faint' />
                                <span className='truncate'>Create &quot;{trimmed}&quot;</span>
                            </button>
                        )}
                    </div>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
};

const DeckTagEditor = ({ deckId, tags = [] }) => {
    const [isBusy, setIsBusy] = useState(false);
    const busyRef = useRef(false);

    // One change at a time, so a response can't land after a later change's and undo it
    const run = async (startMutation) => {
        if (busyRef.current) {
            return false;
        }

        busyRef.current = true;
        setIsBusy(true);

        try {
            await startMutation().unwrap();

            return true;
        } catch (err) {
            toast.error(
                err?.data?.message || (typeof err === 'string' ? err : 'Your tags were not saved')
            );

            return false;
        } finally {
            busyRef.current = false;
            setIsBusy(false);
        }
    };

    return (
        <div className='flex flex-wrap items-center gap-1.5'>
            {tags.map((tag) => (
                <DeckTagMenu key={tag.id} deckId={deckId} tag={tag} isBusy={isBusy} run={run} />
            ))}
            {tags.length < MaxTagsPerDeck && (
                <AddDeckTag deckId={deckId} deckTags={tags} isBusy={isBusy} run={run} />
            )}
        </div>
    );
};

export default DeckTagEditor;
