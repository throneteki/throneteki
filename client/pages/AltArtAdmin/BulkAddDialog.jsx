import React, { useState } from 'react';
import { Button } from '@heroui/react';

import Dialog from '../../Components/Site/Dialog';
import { TextAreaField } from '../../Components/Site/Field';
import PendingButton from '../../Components/Site/PendingButton';
import { failureMessage } from '../../Components/AltArts/altArtFormat';
import { toast } from 'react-toastify';

const NameBlock = ({ title, tone, children }) => (
    <div>
        <p className={tone === 'danger' ? 'text-sm text-danger' : 'text-sm text-ink-dim'}>
            {title}
        </p>
        <ul className='mt-1 max-h-40 overflow-y-auto border border-gold-hair bg-well'>
            {children}
        </ul>
    </div>
);

const Row = ({ name, note }) => (
    <li className='flex items-baseline justify-between gap-3 border-b border-gold-hair px-3 py-1.5 text-sm last:border-b-0'>
        <span className='min-w-0 truncate text-ink'>{name}</span>
        {note && <span className='shrink-0 text-xs text-ink-faint'>{note}</span>}
    </li>
);

const BulkAddDialog = ({ isOpen, onClose, onCheck, onAdd }) => {
    const [text, setText] = useState('');
    const [review, setReview] = useState();
    const [isChecking, setIsChecking] = useState(false);
    const [wasOpen, setWasOpen] = useState(isOpen);

    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setText('');
            setReview(undefined);
        }
    }

    const names = text
        .split(/[\n,]/)
        .map((name) => name.trim())
        .filter(Boolean);

    const check = async () => {
        setIsChecking(true);
        try {
            setReview(await onCheck(names));
        } catch (err) {
            toast.error(failureMessage('check the usernames', err));
        } finally {
            setIsChecking(false);
        }
    };

    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title='Bulk add accounts'
            footer={
                <div className='flex w-full justify-end gap-2'>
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
                                Add {review.found.length}{' '}
                                {review.found.length === 1 ? 'account' : 'accounts'}
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button variant='tertiary' onPress={onClose}>
                                Cancel
                            </Button>
                            <PendingButton
                                variant='primary'
                                isDisabled={names.length === 0}
                                isPending={isChecking}
                                onPress={check}
                            >
                                Check names
                            </PendingButton>
                        </>
                    )}
                </div>
            }
        >
            {review ? (
                <div className='flex flex-col gap-3'>
                    <NameBlock title={`Will be added (${review.found.length})`}>
                        {review.found.length === 0 ? (
                            <Row name='None' />
                        ) : (
                            review.found.map((user) => (
                                <Row
                                    key={user.username}
                                    name={user.username}
                                    note={user.verified ? undefined : 'Email not verified'}
                                />
                            ))
                        )}
                    </NameBlock>
                    {review.skipped.length > 0 && (
                        <NameBlock
                            title={`Won’t be added (${review.skipped.length})`}
                            tone='danger'
                        >
                            {review.skipped.map((item) => (
                                <Row key={item.name} name={item.name} note={item.reason} />
                            ))}
                        </NameBlock>
                    )}
                </div>
            ) : (
                <TextAreaField
                    aria-label='Usernames'
                    description='One per line, or separated by commas. Each is checked before anything is added.'
                    rows={8}
                    value={text}
                    onValueChange={setText}
                    isDisabled={isChecking}
                />
            )}
        </Dialog>
    );
};

export default BulkAddDialog;
