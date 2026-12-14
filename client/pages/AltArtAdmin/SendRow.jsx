import React from 'react';
import classNames from 'classnames';
import { Label, ProgressBar } from '@heroui/react';

import PendingButton from '../../Components/Site/PendingButton';
import Tag from '../../Components/Site/Tag';

import { formatCount, formatDayTime, sendPhase } from '../../Components/AltArts/altArtFormat';

const Phases = {
    failed: {
        label: 'Failed',
        tone: 'danger',
        row: 'border-danger/70 bg-danger/8 shadow-md shadow-danger/15'
    },
    running: { label: 'Sending', tone: 'warning', row: 'border-warning/50' },
    emailing: { label: 'Emailing', tone: 'warning', row: 'border-warning/50' },
    done: { label: 'Done', tone: 'success', row: 'border-success/40' }
};

const Bar = ({ label, value, total, color }) => (
    <ProgressBar
        aria-label={label}
        value={total > 0 ? (value / total) * 100 : 100}
        size='sm'
        color={color}
        className='flex min-w-40 flex-1 flex-col gap-0.5'
    >
        <div className='flex items-baseline justify-between gap-2 text-xs'>
            <Label className='text-ink-faint'>{label}</Label>
            <span className='tabular-nums text-ink-faint'>
                {formatCount(value)} / {formatCount(total)}
            </span>
        </div>
        <ProgressBar.Track>
            <ProgressBar.Fill />
        </ProgressBar.Track>
    </ProgressBar>
);

const SendRow = ({ send, pending, onRetry, onRetryEmails }) => {
    const state = Phases[sendPhase(send)];
    const isFailed = send.status === 'failed';

    return (
        <div className={classNames('flex flex-col gap-2 border px-3 py-2', state.row)}>
            <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                <Tag tone={state.tone}>{state.label}</Tag>
                <span className='min-w-0 truncate text-sm text-ink'>
                    {send.cardName} · {send.occasion}
                </span>
                <span className='text-xs text-ink-faint sm:ms-auto'>
                    {formatCount(send.total)} accounts · by {send.sentBy ?? 'a deleted account'} ·{' '}
                    {formatDayTime(send.createdAt)}
                </span>
            </div>
            <div className='flex flex-wrap items-end gap-x-4 gap-y-2'>
                <Bar
                    label='Added to accounts'
                    value={send.processed}
                    total={send.total}
                    color={isFailed ? 'danger' : 'accent'}
                />
                <Bar
                    label='Emailed'
                    value={send.emailsSent}
                    total={send.emailsTotal}
                    color={send.emailsFailed > 0 ? 'warning' : 'success'}
                />
                {isFailed && (
                    <PendingButton
                        size='sm'
                        variant='tertiary'
                        isPending={pending === 'send'}
                        onPress={() => onRetry(send._id)}
                    >
                        Retry send
                    </PendingButton>
                )}
                {send.emailsFailed > 0 && (
                    <PendingButton
                        size='sm'
                        variant='tertiary'
                        isPending={pending === 'emails'}
                        onPress={() => onRetryEmails(send._id)}
                    >
                        Retry {formatCount(send.emailsFailed)} failed{' '}
                        {send.emailsFailed === 1 ? 'email' : 'emails'}
                    </PendingButton>
                )}
            </div>
            {(isFailed || send.note) && (
                <div className='flex flex-col gap-0.5 text-xs'>
                    {isFailed && (
                        <span className='text-danger'>
                            Stopped after {formatCount(send.processed)} of {formatCount(send.total)}{' '}
                            accounts.{send.error && ` ${send.error}.`}
                        </span>
                    )}
                    {send.note && <span className='text-ink-faint'>Admin note: {send.note}</span>}
                </div>
            )}
        </div>
    );
};

export default SendRow;
