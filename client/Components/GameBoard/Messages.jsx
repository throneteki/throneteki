import React, { memo, useState } from 'react';
import classNames from 'classnames';
import { useSelector } from 'react-redux';
import { Button, Link } from '@heroui/react';
import { faFlag } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBell,
    faCircleCheck,
    faCircleExclamation,
    faCircleInfo,
    faTriangleExclamation
} from '@fortawesome/free-solid-svg-icons';
import UserAvatar from '../Site/UserAvatar';

import CardBackImage from '../../assets/img/cardback.png';
import GoldImage from '../../assets/img/stats/gold.png';

import { Constants, ThronesIcons } from '../../constants';
import ThronesIcon from './ThronesIcon';
import CardHoverable from '../Images/CardHoverable';

const tokens = {
    card: { className: 'h-4 w-3 inline', imageSrc: CardBackImage },
    cards: { className: 'h-4 w-3 inline', imageSrc: CardBackImage },
    gold: { className: 'h-3 w-3 inline mt-1', imageSrc: GoldImage }
};

const alertStyles = {
    success: { icon: faCircleCheck, className: 'text-ink', iconClass: 'text-gold' },
    info: { icon: faCircleInfo, className: 'text-ink', iconClass: 'text-gold' },
    bell: { icon: faBell, className: 'text-gold', iconClass: 'text-gold' },
    warning: { icon: faTriangleExclamation, className: 'text-warning', iconClass: 'text-warning' },
    danger: { icon: faCircleExclamation, className: 'text-danger', iconClass: 'text-danger' }
};

const alertColours = {
    success: 'text-success',
    info: 'text-gold',
    danger: 'text-danger',
    bell: 'text-warning',
    warning: 'text-warning'
};

const isChatFragment = (fragment) => fragment?.name && fragment.argType === 'player';

const Divider = ({ isRound, children }) => (
    <div
        className={classNames(
            'flex items-center gap-3 font-display font-semibold',
            isRound ? 'pt-3 text-lg text-gold' : 'pt-1 text-base text-ink-dim'
        )}
    >
        <span className='h-px flex-1 bg-gold-hair' />
        <span className='first-letter:uppercase'>{children}</span>
        <span className='h-px flex-1 bg-gold-hair' />
    </div>
);

const processKeywords = (message, compact) => {
    const messages = [];
    let i = 0;

    for (const token of message.split(' ')) {
        const lowerToken = token.toLowerCase();

        if (tokens[lowerToken]) {
            const tokenEntry = tokens[lowerToken];

            messages.push(
                <span
                    key={`${token}-${i++}`}
                    className={compact ? undefined : 'inline-flex gap-0.5'}
                >
                    {` ${token} `}
                    <img
                        className={classNames(tokenEntry.className, {
                            'mt-0! align-middle': compact
                        })}
                        src={tokenEntry.imageSrc}
                    />
                </span>
            );
            messages.push(' ');
        } else {
            messages.push(token + ' ');
        }
    }

    return messages;
};

const formatMessageText = (message, compact) => {
    let index = 0;
    const messages = [];

    for (const [key, fragment] of Object.entries(message)) {
        if (fragment === null || fragment === undefined) {
            messages.push(null);

            continue;
        }

        if (key === 'alert') {
            const message = formatMessageText(fragment.message, compact);
            if (compact) {
                messages.push(
                    <span
                        key={index++}
                        className={classNames(
                            alertColours[fragment.type] ?? 'font-semibold text-ink',
                            {
                                capitalize: fragment.type === 'phasestart'
                            }
                        )}
                    >
                        {message}
                    </span>
                );
                continue;
            }
            switch (fragment.type) {
                case 'startofround':
                case 'endofround':
                case 'phasestart':
                    messages.push(
                        <Divider key={index++} isRound={fragment.type !== 'phasestart'}>
                            {message}
                        </Divider>
                    );
                    break;
                case 'success':
                case 'info':
                case 'danger':
                case 'bell':
                case 'warning': {
                    const style = alertStyles[fragment.type];
                    messages.push(
                        <div
                            key={index++}
                            role={fragment.type === 'danger' ? 'alert' : undefined}
                            className={classNames(
                                'flex items-start gap-1.5 font-medium',
                                style.className
                            )}
                        >
                            <FontAwesomeIcon
                                icon={style.icon}
                                className={classNames(
                                    'mt-[0.2em] shrink-0 text-[0.9em]',
                                    style.iconClass
                                )}
                            />
                            <span className='min-w-0'>{message}</span>
                        </div>
                    );
                    break;
                }

                default:
                    messages.concat(message);
                    break;
            }
        } else if (fragment.message) {
            messages.concat(formatMessageText(fragment.message, compact));
        } else if (fragment.link && fragment.label) {
            messages.push(
                <Link key={index++} href={fragment.link} target='_blank' rel='noopener noreferrer'>
                    {fragment.label}
                </Link>
            );
        } else if (fragment.code && fragment.label) {
            messages.push(
                <span key={index++} className='cursor-pointer text-gold hover:text-ink'>
                    <CardHoverable code={fragment.code} art={fragment.art}>
                        {fragment.label}
                    </CardHoverable>
                </span>
            );
        } else if (isChatFragment(fragment)) {
            messages.push(
                <span
                    key={index++}
                    className={classNames(
                        'font-semibold',
                        Constants.ColorClassByRole[fragment.role] || 'text-ink'
                    )}
                >
                    {fragment.name}
                </span>
            );
        } else if (fragment.argType === 'nonAvatarPlayer') {
            const roleClass = Constants.ColorClassByRole[fragment.role?.toLowerCase()];
            const userClass = classNames('username font-semibold', roleClass || 'text-ink');

            messages.push(
                <span key={index++} className={userClass}>
                    {fragment.name}
                </span>
            );
        } else if (ThronesIcons.includes(fragment)) {
            messages.push(
                <ThronesIcon
                    key={index++}
                    icon={fragment}
                    className={compact ? 'align-middle leading-none' : undefined}
                />
            );
        } else {
            const messageFragment = processKeywords(fragment.toString(), compact);
            messages.push(
                <span key={index++} className='message-fragment'>
                    {messageFragment}
                </span>
            );
        }
    }

    return messages;
};

const timeOf = (message) => {
    const date = message.date ? new Date(message.date) : null;
    if (!date || Number.isNaN(date.getTime())) {
        return null;
    }

    return {
        iso: date.toISOString(),
        text: date.toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        })
    };
};

const LogTime = ({ time }) => (
    <time
        dateTime={time?.iso}
        className='shrink-0 pt-px text-xs leading-[--spacing(4.8)] whitespace-nowrap text-ink-faint tabular-nums'
    >
        {time?.text}
    </time>
);

const Message = memo(function Message({ message, username, compact, showTimes, arrive, onReport }) {
    // Decided once, when it first shows, so a re-render part way through never cuts the fade short
    const [arriving] = useState(arrive);
    const fragments = Object.values(message.message || {});
    const sender = fragments.find(isChatFragment);

    if (compact) {
        return (
            <div className={classNames('wrap-break-word', { 'chat-arrive': arriving })}>
                {formatMessageText(message.message, compact)}
            </div>
        );
    }

    const time = timeOf(message);
    const row = { 'data-log-row': '', 'data-time': time?.text };

    if (sender) {
        const text = fragments.slice(fragments.indexOf(sender) + 1);
        const canReport =
            onReport && username && message.id && !message.pending && sender.name !== username;

        return (
            <div
                {...row}
                data-log-sender=''
                className={classNames('group/line flex gap-2 py-1 leading-[--spacing(4.8)]', {
                    '-mx-2 bg-white/[0.035] px-2': sender.name === username,
                    'opacity-60': message.pending,
                    'chat-arrive': arriving
                })}
            >
                {showTimes && <LogTime time={time} />}
                <UserAvatar username={sender.name} size='sm' className='mt-0.5 shrink-0' />
                <div data-log-text='' className='min-w-0 flex-1 wrap-break-word'>
                    <span
                        className={classNames(
                            'block text-sm font-semibold',
                            Constants.ColorClassByRole[sender.role] || 'text-ink'
                        )}
                    >
                        {sender.name}
                    </span>
                    <span className='text-ink'>{formatMessageText(text)}</span>
                </div>
                {canReport && (
                    <Button
                        isIconOnly
                        size='sm'
                        variant='ghost'
                        aria-label='Report message'
                        className='h-6 w-6 min-w-6 shrink-0 text-ink-faint focus-visible:opacity-100 group-hover/line:opacity-100 [@media(hover:hover)]:opacity-0'
                        onPress={() =>
                            onReport({
                                messageId: message.id,
                                username: sender.name,
                                text: text
                                    .map((fragment) =>
                                        typeof fragment === 'string'
                                            ? fragment
                                            : (fragment?.name ?? fragment?.label ?? '')
                                    )
                                    .join('')
                            })
                        }
                    >
                        <FontAwesomeIcon icon={faFlag} />
                    </Button>
                )}
            </div>
        );
    }

    const rowClass = classNames('wrap-break-word leading-[--spacing(4.8)] text-ink-dim', {
        'opacity-60': message.pending,
        'chat-arrive': arriving
    });

    if (!showTimes) {
        return (
            <div {...row} data-log-text='' className={rowClass}>
                {formatMessageText(message.message)}
            </div>
        );
    }

    return (
        <div {...row} className={classNames('flex gap-2', rowClass)}>
            <LogTime time={time} />
            <div data-log-text='' className='min-w-0 flex-1'>
                {formatMessageText(message.message)}
            </div>
        </div>
    );
});

const Messages = ({
    messages,
    compact = false,
    showTimes = false,
    arriveFrom = Infinity,
    onReport
}) => {
    const username = useSelector((state) => state.auth.user?.username);

    return (
        <>
            {messages.map((message, index) => (
                <Message
                    key={index}
                    message={message}
                    username={username}
                    compact={compact}
                    showTimes={showTimes}
                    arrive={index >= arriveFrom}
                    onReport={onReport}
                />
            ))}{' '}
        </>
    );
};

export default memo(Messages);
