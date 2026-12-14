import React, { useMemo, useState } from 'react';
import { Button } from '@heroui/react';

import Field from '../../Components/Site/Field';
import PendingButton from '../../Components/Site/PendingButton';
import { failureMessage, formatCount } from '../../Components/AltArts/altArtFormat';
import AccountsView from './AccountsView';
import BulkAddDialog from './BulkAddDialog';

const splitNames = (text) =>
    text
        .split(/[\n,]/)
        .map((name) => name.trim())
        .filter(Boolean);

const AccountList = ({ artId, accounts, onChange, lookup, loadEligible }) => {
    const [text, setText] = useState('');
    const [problem, setProblem] = useState();
    const [isBulkOpen, setIsBulkOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const rows = useMemo(() => accounts.map((account) => ({ name: account.username })), [accounts]);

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
            const result = await lookup(fresh);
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
                })),
                ...result.unverified.map((name) => ({
                    name,
                    reason: 'Email not verified',
                    index: order(name)
                })),
                ...result.disabled.map((name) => ({
                    name,
                    reason: 'Account disabled',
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
        setIsLoading(true);
        try {
            result = await classify(entered);
        } catch (err) {
            setProblem(failureMessage('check the usernames', err));
            return;
        } finally {
            setIsLoading(false);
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
                <div className='flex flex-col gap-2'>
                    <div className='flex flex-wrap items-center justify-between gap-3 text-sm text-ink-dim'>
                        <span>
                            {formatCount(accounts.length)}{' '}
                            {accounts.length === 1 ? 'account' : 'accounts'} to send to
                        </span>
                        <Button size='sm' variant='ghost' onPress={() => onChange([])}>
                            Clear all
                        </Button>
                    </div>
                    <AccountsView
                        label='accounts to send to'
                        rows={rows}
                        onRemove={(name) =>
                            onChange(accounts.filter((account) => account.username !== name))
                        }
                    />
                </div>
            )}
            <BulkAddDialog
                isOpen={isBulkOpen}
                onClose={() => setIsBulkOpen(false)}
                onCheck={classify}
                onLoadAll={async () => {
                    const listed = new Set(
                        accounts.map((account) => account.username.toLowerCase())
                    );

                    return (await loadEligible()).filter(
                        (account) => !listed.has(account.username.toLowerCase())
                    );
                }}
                onAdd={(found) => onChange([...accounts, ...found])}
            />
        </div>
    );
};

export default AccountList;
