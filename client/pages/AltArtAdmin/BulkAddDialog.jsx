import React, { useMemo, useState } from 'react';
import { Button } from '@heroui/react';
import { toast } from 'react-toastify';

import Dialog from '../../Components/Site/Dialog';
import { TextAreaField } from '../../Components/Site/Field';
import PendingButton from '../../Components/Site/PendingButton';
import { failureMessage, formatCount } from '../../Components/AltArts/altArtFormat';
import AccountsView from './AccountsView';

const Section = ({ title, tone, children }) => (
    <section className='flex flex-col gap-1.5'>
        <h3 className={tone === 'danger' ? 'text-sm text-danger' : 'text-sm text-ink-dim'}>
            {title}
        </h3>
        {children}
    </section>
);

const BulkAddDialog = ({ isOpen, onClose, onCheck, onLoadAll, onAdd }) => {
    const [text, setText] = useState('');
    const [review, setReview] = useState();
    const [loading, setLoading] = useState();
    const [wasOpen, setWasOpen] = useState(isOpen);

    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setText('');
            setReview(undefined);
        }
    }

    const names = useMemo(
        () =>
            text
                .split(/[\n,]/)
                .map((name) => name.trim())
                .filter(Boolean),
        [text]
    );
    const foundRows = useMemo(
        () => review?.found.map((user) => ({ name: user.username })) ?? [],
        [review]
    );
    const skippedRows = useMemo(
        () =>
            review?.skipped.map((item) => ({
                name: item.name,
                note: item.reason,
                group: item.reason
            })) ?? [],
        [review]
    );

    const load = async (kind, getReview) => {
        setLoading(kind);
        try {
            setReview(await getReview());
        } catch (err) {
            toast.error(failureMessage('check the accounts', err));
        } finally {
            setLoading(undefined);
        }
    };

    const checkNames = () => load('names', () => onCheck(names));
    const loadAll = () =>
        load('all', async () => ({ found: await onLoadAll(), skipped: [], isEveryone: true }));

    return (
        <Dialog
            isOpen={isOpen}
            size='lg'
            onOpenChange={(open) => !open && !loading && onClose()}
            title='Bulk add accounts'
            footer={
                <div className='flex w-full flex-wrap justify-end gap-2'>
                    {review ? (
                        <>
                            <Button variant='tertiary' onPress={() => setReview(undefined)}>
                                Back
                            </Button>
                            <Button
                                variant='primary'
                                isDisabled={review.found.length === 0}
                                onPress={() => {
                                    onAdd(review.found);
                                    onClose();
                                }}
                            >
                                Add {formatCount(review.found.length)}{' '}
                                {review.found.length === 1 ? 'account' : 'accounts'}
                            </Button>
                        </>
                    ) : (
                        <>
                            <PendingButton
                                variant='tertiary'
                                className='sm:me-auto'
                                isDisabled={!!loading}
                                isPending={loading === 'all'}
                                onPress={loadAll}
                            >
                                All verified accounts
                            </PendingButton>
                            <Button variant='tertiary' isDisabled={!!loading} onPress={onClose}>
                                Cancel
                            </Button>
                            <PendingButton
                                variant='primary'
                                isDisabled={names.length === 0 || !!loading}
                                isPending={loading === 'names'}
                                onPress={checkNames}
                            >
                                Check names
                            </PendingButton>
                        </>
                    )}
                </div>
            }
        >
            {review ? (
                <div className='flex flex-col gap-4'>
                    {review.isEveryone && (
                        <p className='text-sm text-ink-dim'>
                            Every verified, enabled account that doesn&apos;t have this art and
                            isn&apos;t in the list yet. Review them before adding.
                        </p>
                    )}
                    <Section title={`Will be added (${formatCount(review.found.length)})`}>
                        <AccountsView label='accounts to add' rows={foundRows} />
                    </Section>
                    {review.skipped.length > 0 && (
                        <Section
                            title={`Won’t be added (${formatCount(review.skipped.length)})`}
                            tone='danger'
                        >
                            <AccountsView label='names not added' rows={skippedRows} />
                        </Section>
                    )}
                </div>
            ) : (
                <TextAreaField
                    aria-label='Usernames'
                    description='One per line, or separated by commas. Each is checked before anything is added. Or add every verified account.'
                    rows={8}
                    value={text}
                    onValueChange={setText}
                    isDisabled={!!loading}
                />
            )}
        </Dialog>
    );
};

export default BulkAddDialog;
