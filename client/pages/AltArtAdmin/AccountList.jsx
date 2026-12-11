import React, { useState } from 'react';
import { Button } from '@heroui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';

import Field from '../../Components/Site/Field';
import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';
import { failureMessage } from '../../Components/AltArts/altArtFormat';
import { usePreviewAltArtRecipientsMutation } from '../../redux/middleware/api';
import BulkAddDialog from './BulkAddDialog';

const splitNames = (text) =>
    text
        .split(/[\n,]/)
        .map((name) => name.trim())
        .filter(Boolean);

const AccountList = ({ artId, accounts, onChange }) => {
    const [text, setText] = useState('');
    const [problem, setProblem] = useState();
    const [isBulkOpen, setIsBulkOpen] = useState(false);
    const [check, { isLoading }] = usePreviewAltArtRecipientsMutation();

    // Sorts entered names into accounts that can be added and names that can't, with why
    const classify = async (entered) => {
        const listed = new Set(accounts.map((account) => account.username.toLowerCase()));
        const seen = new Set();
        const skipped = [];
        const fresh = [];

        const order = (name) =>
            entered.findIndex((item) => item.toLowerCase() === name.toLowerCase());

        entered.forEach((name, index) => {
            const key = name.toLowerCase();
            if (seen.has(key)) {
                skipped.push({ name, reason: 'Entered more than once', index });
            } else if (listed.has(key)) {
                skipped.push({ name, reason: 'Already in the list', index });
            } else {
                fresh.push(name);
            }

            seen.add(key);
        });

        let found = [];
        if (fresh.length > 0) {
            const result = await check({ id: artId, usernames: fresh }).unwrap();
            found = result.found;
            skipped.push(
                ...result.notFound.map((name) => ({
                    name,
                    reason: 'No account found',
                    index: order(name)
                })),
                ...result.alreadyHave.map((name) => ({
                    name,
                    reason: 'Already has this art',
                    index: order(name)
                }))
            );
        }

        return {
            found: [...found].sort((a, b) => order(a.username) - order(b.username)),
            skipped: skipped.sort((a, b) => a.index - b.index)
        };
    };

    const add = async () => {
        const entered = splitNames(text);
        if (entered.length === 0 || isLoading) {
            return;
        }

        let result;
        try {
            result = await classify(entered);
        } catch (err) {
            setProblem(failureMessage('check the usernames', err));
            return;
        }

        if (result.found.length > 0) {
            onChange([...accounts, ...result.found]);
        }

        const reasons = [...new Set(result.skipped.map((item) => item.reason))];
        setProblem(
            reasons.length > 0
                ? reasons
                      .map(
                          (reason) =>
                              `${reason}: ${result.skipped
                                  .filter((item) => item.reason === reason)
                                  .map((item) => item.name)
                                  .join(', ')}`
                      )
                      .join('. ')
                : undefined
        );
        setText(result.skipped.map((item) => item.name).join(', '));
    };

    return (
        <div className='flex flex-col gap-3'>
            <p className='text-sm text-ink-dim'>Accounts</p>
            <form
                className='flex flex-wrap items-start gap-2'
                onSubmit={(event) => {
                    event.preventDefault();
                    add();
                }}
            >
                <Field
                    aria-label='Username to add'
                    className='min-w-0 flex-1 basis-full sm:basis-0'
                    placeholder='Type a username'
                    description={
                        artId
                            ? 'Checked against real accounts before it joins the list'
                            : 'Choose an art first'
                    }
                    value={text}
                    onValueChange={(value) => {
                        setText(value);
                        setProblem(undefined);
                    }}
                    errorMessage={problem}
                    isDisabled={!artId || isLoading}
                    autoComplete='off'
                />
                <PendingButton
                    type='submit'
                    variant='secondary'
                    isDisabled={!artId || !text.trim()}
                    isPending={isLoading}
                >
                    Add
                </PendingButton>
                <Button
                    variant='tertiary'
                    isDisabled={!artId || isLoading}
                    onPress={() => setIsBulkOpen(true)}
                >
                    Bulk add
                </Button>
            </form>
            {accounts.length > 0 && (
                <div className='border border-gold-hair bg-well'>
                    <div className='flex items-center justify-between gap-3 border-b border-gold-hair px-3 py-1.5 text-xs text-ink-faint'>
                        <span>
                            {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'} to
                            send to
                        </span>
                        <Button size='sm' variant='ghost' onPress={() => onChange([])}>
                            Clear all
                        </Button>
                    </div>
                    <ul className='max-h-56 overflow-y-auto'>
                        {accounts.map((account) => (
                            <li
                                key={account.username}
                                className='flex items-center gap-2 border-b border-gold-hair px-3 py-1.5 last:border-b-0'
                            >
                                <span className='min-w-0 flex-1 truncate text-ink'>
                                    {account.username}
                                </span>
                                {!account.verified && (
                                    <Tag tone='warning' className='shrink-0'>
                                        Email not verified
                                    </Tag>
                                )}
                                <Button
                                    isIconOnly
                                    size='sm'
                                    variant='ghost'
                                    aria-label={`Remove ${account.username}`}
                                    onPress={() =>
                                        onChange(
                                            accounts.filter(
                                                (item) => item.username !== account.username
                                            )
                                        )
                                    }
                                >
                                    <FontAwesomeIcon icon={faXmark} />
                                </Button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <BulkAddDialog
                isOpen={isBulkOpen}
                onClose={() => setIsBulkOpen(false)}
                onCheck={classify}
                onAdd={(found) => onChange([...accounts, ...found])}
            />
        </div>
    );
};

export default AccountList;
