import React from 'react';
import classNames from 'classnames';

// Must stay in step with TagColours in server/services/DeckTagService.js
export const TagColours = {
    red: 'bg-tag-red',
    orange: 'bg-tag-orange',
    yellow: 'bg-tag-yellow',
    green: 'bg-tag-green',
    teal: 'bg-tag-teal',
    blue: 'bg-tag-blue',
    purple: 'bg-tag-purple',
    pink: 'bg-tag-pink'
};

export const TagDot = ({ colour, className }) => (
    <span
        aria-hidden
        className={classNames(
            'inline-block size-2 shrink-0 rounded-full',
            TagColours[colour],
            className
        )}
    />
);

const DeckTag = ({ tag, className }) => (
    <span
        className={classNames(
            'inline-flex max-w-full items-center gap-1.5 border border-gold-hair px-1.5 py-px text-xs text-ink-dim',
            className
        )}
    >
        <TagDot colour={tag.colour} />
        <span className='truncate'>{tag.name}</span>
    </span>
);

export const DeckTags = ({ tags, className, tagClassName }) =>
    tags?.length > 0 ? (
        <span className={classNames('flex flex-wrap gap-1', className)}>
            {tags.map((tag) => (
                <DeckTag key={tag.id} tag={tag} className={tagClassName} />
            ))}
        </span>
    ) : null;

export default DeckTag;
