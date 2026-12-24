import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import Messages from './Messages';
import { Tabs } from '@heroui/react';
import Button from '../Site/Button';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faClock, faCommentSlash, faCopy } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import classNames from 'classnames';
import ChatArea from '../Site/ChatArea';
import { isChatMessage } from './chatMessages';
import TypingNote from './TypingNote';
import { typingStore } from './typingStore';

const filterKey = 'gameChatFilter';
const timesKey = 'gameChatTimes';
const swipeDistance = 60;

const closesUpwards = () =>
    ['narrow', 'short'].includes(document.documentElement.dataset.boardLayout) ||
    window.matchMedia('(max-width: 767px)').matches;

const scrollPositions = (root) =>
    [...root.querySelectorAll('*')]
        .filter((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)
        .map((el) => [el, el.scrollTop, el.scrollLeft]);

const useSwipeToClose = (isOpen, onClose) => {
    const start = useRef(null);
    return {
        onTouchStart: (event) => {
            const touch = event.touches[0];
            start.current =
                isOpen && event.touches.length === 1
                    ? {
                          x: touch.clientX,
                          y: touch.clientY,
                          scrolls: scrollPositions(event.currentTarget)
                      }
                    : null;
        },
        onTouchEnd: (event) => {
            const from = start.current;
            start.current = null;
            const touch = event.changedTouches[0];
            if (!from || !touch) {
                return;
            }
            const scrolled = from.scrolls.some(
                ([el, top, left]) => el.scrollTop !== top || el.scrollLeft !== left
            );
            const dx = touch.clientX - from.x;
            const dy = touch.clientY - from.y;
            const closing = closesUpwards()
                ? -dy > swipeDistance && -dy > Math.abs(dx)
                : dx > swipeDistance && dx > Math.abs(dy);
            if (closing && !scrolled) {
                onClose();
            }
        }
    };
};
const savedFilter = () => {
    try {
        return localStorage.getItem(filterKey) === 'chat' ? 'chat' : 'all';
    } catch {
        return 'all';
    }
};

const savedTimes = () => {
    try {
        return localStorage.getItem(timesKey) === 'on';
    } catch {
        return false;
    }
};

const logText = (panel) =>
    [...panel.querySelectorAll('[data-log-row]')]
        .map((row) => {
            const lines = (row.querySelector('[data-log-text]') ?? row).innerText
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean);
            const text = row.hasAttribute('data-log-sender')
                ? `${lines[0]}: ${lines.slice(1).join(' ')}`
                : lines.join(' ');
            return row.dataset.time ? `${row.dataset.time} ${text}` : text;
        })
        .join('\n');

const tabClass = 'whitespace-nowrap px-3 text-sm';

const GameChat = ({
    isOpen,
    onToggle,
    messages,
    onSendChat,
    onTyping,
    muted,
    className,
    inputRef,
    onUnreadChange,
    onReport,
    animate = false
}) => {
    const messagePanel = useRef(null);
    const [filter, setFilter] = useState(savedFilter);
    const chooseFilter = (key) => {
        setFilter(key);
        try {
            localStorage.setItem(filterKey, key);
        } catch {
            // Remembering the choice is a nicety
        }
    };

    const [showTimes, setShowTimes] = useState(savedTimes);
    const toggleTimes = () => {
        setShowTimes(!showTimes);
        try {
            localStorage.setItem(timesKey, showTimes ? 'off' : 'on');
        } catch {
            // Remembering the choice is a nicety
        }
    };

    const chatCount = useMemo(() => messages.filter(isChatMessage).length, [messages]);
    const shown = useMemo(
        () => (filter === 'chat' ? messages.filter(isChatMessage) : messages),
        [messages, filter]
    );
    const shownBefore = useRef({ filter, count: shown.length });
    const switched = shownBefore.current.filter !== filter;
    const arriveFrom = animate && !switched ? shownBefore.current.count : Infinity;
    useEffect(() => {
        shownBefore.current = { filter, count: shown.length };
    }, [filter, shown.length]);

    const lastChat = useMemo(() => messages.findLast(isChatMessage), [messages]);
    const lastChatAt = useRef(lastChat?.date);
    useEffect(() => {
        if (!lastChat || lastChat.date === lastChatAt.current) {
            return;
        }
        lastChatAt.current = lastChat.date;
        const sender = Object.values(lastChat.message ?? {}).find(
            (fragment) => fragment?.argType === 'player'
        );
        if (sender) {
            typingStore.stop(sender.name);
        }
    }, [lastChat]);

    const [seen, setSeen] = useState(0);
    useEffect(() => {
        if (isOpen) {
            setSeen(chatCount);
        }
    }, [isOpen, chatCount]);
    const unread = isOpen ? 0 : Math.max(0, chatCount - seen);
    useEffect(() => {
        onUnreadChange?.(unread);
    }, [unread, onUnreadChange]);

    const writeChatToClipboard = useCallback(() => {
        if (messagePanel.current) {
            navigator.clipboard
                .writeText(logText(messagePanel.current))
                .then(() => toast.success('Game log copied'))
                .catch(() => toast.error('The game log could not be copied'));
        }
    }, []);

    const swipe = useSwipeToClose(isOpen, onToggle);
    const placeholder = muted ? 'Spectators can’t chat in this game' : 'Chat';

    // The drawer squishes the chat rather than letting it flow off screen, so DnD-kit never auto-scrolls off screen
    return (
        <>
            <div
                aria-hidden
                className={classNames(
                    'absolute inset-0 z-299 hidden bg-(--chat-scrim) transition-opacity duration-500 ease-smooth max-md:block phone-board:hidden',
                    isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
                )}
                onClick={isOpen ? onToggle : undefined}
            />
            <div className={classNames(className, 'chat-drawer', { 'chat-open': isOpen })}>
                <div className='chat-panel h-full w-full overflow-hidden phone-board:bg-panel/95 phone-board:p-[max(0px,calc(var(--safe-top)-var(--board-chat-top,0px)))_env(safe-area-inset-right,0px)_var(--safe-bottom)_env(safe-area-inset-left,0px)]'>
                    <div
                        aria-hidden
                        className='pointer-events-none absolute inset-y-0 left-0 z-1 w-px bg-gold-hair phone-chat:top-auto phone-chat:right-0 phone-chat:h-px phone-chat:w-auto'
                    />
                    <div
                        className='flex h-full w-full min-w-96 flex-col hud-zoom bg-panel/90 phone-chat:min-w-0'
                        {...swipe}
                    >
                        <div className='box-content flex h-10 shrink-0 items-center gap-2 border-b border-gold-hair px-3 short-board:pr-[calc(var(--board-top-tools-width,0px)/var(--ui-scale,1)+0.5rem)]'>
                            <Button
                                aria-label='Copy the game log'
                                title='Copy the game log'
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                className='text-ink-dim'
                                onPress={writeChatToClipboard}
                            >
                                <FontAwesomeIcon icon={faCopy} />
                            </Button>
                            <Button
                                aria-label='Show times'
                                aria-pressed={showTimes}
                                title='Show times'
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                className={showTimes ? 'text-gold' : 'text-ink-dim'}
                                onPress={toggleTimes}
                            >
                                <FontAwesomeIcon icon={faClock} />
                            </Button>
                            <Tabs
                                selectedKey={filter}
                                onSelectionChange={chooseFilter}
                                className='ml-auto'
                            >
                                <Tabs.ListContainer>
                                    <Tabs.List aria-label='Show'>
                                        <Tabs.Tab id='chat' className={tabClass}>
                                            Chat
                                            <Tabs.Indicator />
                                        </Tabs.Tab>
                                        <Tabs.Tab id='all' className={tabClass}>
                                            Chat and log
                                            <Tabs.Indicator />
                                        </Tabs.Tab>
                                    </Tabs.List>
                                </Tabs.ListContainer>
                            </Tabs>
                            <Button
                                aria-label='Hide chat'
                                title='Hide chat'
                                isIconOnly
                                variant='ghost'
                                className='chat-close hidden h-10 w-10 min-w-10 text-lg text-ink-dim'
                                onPress={onToggle}
                            >
                                <FontAwesomeIcon icon={faCommentSlash} />
                            </Button>
                        </div>
                        <ChatArea
                            ref={messagePanel}
                            classNames={{
                                wrapper: 'flex-1 min-h-0',
                                input: 'box-content min-h-8.5 justify-center border-t border-gold-hair p-0.75',
                                // iOS zooms the page in on a field whose text is under 16px
                                textarea:
                                    'min-h-8.5 py-[calc((--spacing(8.5)-1lh)/2-1.5px)] phone-board:text-[calc(--spacing(4)/var(--ui-scale,1))]!',
                                messages:
                                    'flex flex-col gap-1.5 overflow-x-hidden px-3 py-2 text-sm'
                            }}
                            isOpen={isOpen}
                            messageCount={shown.length}
                            onSendMessage={onSendChat}
                            onTyping={muted ? undefined : onTyping}
                            status={<TypingNote className='px-3 pb-1 text-ink-faint' />}
                            isInputDisabled={muted}
                            placeholder={placeholder}
                            inputRef={inputRef}
                            glide={animate && !switched}
                        >
                            <Messages
                                messages={shown}
                                showTimes={showTimes}
                                arriveFrom={arriveFrom}
                                onReport={onReport}
                            />
                        </ChatArea>
                    </div>
                </div>
            </div>
        </>
    );
};

export default GameChat;
