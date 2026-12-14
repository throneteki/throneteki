import React, { useMemo, useState } from 'react';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch, faXmark } from '@fortawesome/free-solid-svg-icons';

import Field from '../../Components/Site/Field';
import { FilterChipGroup } from '../../Components/Site/FilterChip';
import { formatCount } from '../../Components/AltArts/altArtFormat';
import Pager from '../../Components/Site/Pager';
import Tag from '../../Components/Site/Tag';

const LargeListSize = 50;
const PageSize = 100;

const Row = ({ row, onRemove }) => (
    <li className='flex items-center gap-2 border-b border-gold-hair px-3 py-1.5 text-sm last:border-b-0'>
        <span className='min-w-0 flex-1 truncate text-ink'>{row.name}</span>
        {row.note && <Tag className='shrink-0'>{row.note}</Tag>}
        {onRemove && (
            <Button
                isIconOnly
                size='sm'
                variant='ghost'
                aria-label={`Remove ${row.name}`}
                onPress={() => onRemove(row.name)}
            >
                <FontAwesomeIcon icon={faXmark} />
            </Button>
        )}
    </li>
);

const AccountsView = ({ rows, onRemove, label }) => {
    const [search, setSearch] = useState('');
    const [groups, setGroups] = useState([]);
    const [page, setPage] = useState(1);
    const isLarge = rows.length > LargeListSize;

    const filters = useMemo(() => {
        const counts = new Map();
        for (const row of rows) {
            if (row.group) {
                counts.set(row.group, (counts.get(row.group) ?? 0) + 1);
            }
        }

        return [...counts].map(([value, total]) => ({
            value,
            label: `${value} (${formatCount(total)})`
        }));
    }, [rows]);

    const matching = useMemo(() => {
        if (!isLarge) {
            return rows;
        }

        const text = search.trim().toLowerCase();

        return rows.filter(
            (row) =>
                (!text || row.name.toLowerCase().includes(text)) &&
                (groups.length === 0 || groups.includes(row.group))
        );
    }, [rows, isLarge, search, groups]);

    const pages = Math.ceil(matching.length / PageSize);
    // Removing rows can leave the page past the end
    const shownPage = Math.min(page, Math.max(1, pages));
    const first = (shownPage - 1) * PageSize;

    return (
        <div className='flex flex-col gap-2'>
            {isLarge && (
                <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
                    <Field
                        aria-label={`Search ${label}`}
                        className='w-full sm:w-56'
                        placeholder='Search usernames'
                        startContent={<FontAwesomeIcon icon={faSearch} />}
                        value={search}
                        onValueChange={(value) => {
                            setSearch(value);
                            setPage(1);
                        }}
                    />
                    {filters.length > 1 && (
                        <FilterChipGroup
                            label={`Filter ${label}`}
                            options={filters}
                            value={groups}
                            onChange={(value) => {
                                setGroups(value);
                                setPage(1);
                            }}
                        />
                    )}
                </div>
            )}
            <ul
                aria-label={label}
                className='max-h-64 overflow-y-auto border border-gold-hair bg-well'
            >
                {matching.slice(first, first + PageSize).map((row, index) => (
                    <Row key={`${row.name}-${first + index}`} row={row} onRemove={onRemove} />
                ))}
                {matching.length === 0 && (
                    <li className='px-3 py-2 text-sm text-ink-faint'>No matching accounts</li>
                )}
            </ul>
            {pages > 1 && (
                <div className='flex flex-wrap items-center justify-between gap-2'>
                    <span className='text-xs tabular-nums text-ink-faint'>
                        {formatCount(first + 1)}–
                        {formatCount(Math.min(first + PageSize, matching.length))} of{' '}
                        {formatCount(matching.length)}
                    </span>
                    <Pager page={shownPage} total={pages} onChange={setPage} />
                </div>
            )}
        </div>
    );
};

export default AccountsView;
