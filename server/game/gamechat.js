import { randomUUID } from 'node:crypto';
import Spectator from './spectator.js';
import Message from './Message.js';

const ReportContextMessages = 20;

class GameChat {
    constructor() {
        this.messages = [];
    }

    addChatMessage(format, player, message) {
        let args = [
            { name: player.name, argType: 'player', role: player.user && player.user.role },
            message
        ];
        let formattedMessage = this.formatMessage(format, args);

        this.messages.push({
            id: randomUUID(),
            type: 'chat',
            from: player.name,
            fromId: player.user?._id,
            date: new Date(),
            message: formattedMessage,
            structuredMessage: Message.structured(format, ...args)
        });
    }

    getReportSnapshot(messageId, reporterName) {
        const chat = this.messages.filter((message) => message.type === 'chat');
        const index = chat.findIndex((message) => message.id === messageId);
        const reported = chat[index];
        if (!reported || reported.from === reporterName) {
            return undefined;
        }

        return {
            from: reported.from,
            fromId: reported.fromId,
            messages: chat
                .slice(Math.max(0, index - ReportContextMessages), index + 1)
                .map((message) => ({
                    id: message.id,
                    from: message.from,
                    text: this.getMessageText(message),
                    time: message.date,
                    reported: message === reported
                }))
        };
    }

    getMessageText(message) {
        return Object.values(message.message)
            .slice(2)
            .map((fragment) =>
                typeof fragment === 'string' ? fragment : (fragment?.name ?? fragment?.label ?? '')
            )
            .join('');
    }

    getFormattedMessage(message) {
        let args = Array.from(arguments).slice(1);
        let argList = args.map((arg) => {
            if (arg instanceof Spectator) {
                return { name: arg.name, argType: 'nonAvatarPlayer', role: arg.role };
            } else if (arg && arg.name && arg.argType === 'player') {
                return { name: arg.name, argType: arg.argType, role: arg.role };
            }

            return arg;
        });

        return this.formatMessage(message, argList);
    }

    addMessage(message, ...args) {
        let formattedMessage = this.getFormattedMessage(message, ...args);

        this.messages.push({
            date: new Date(),
            message: formattedMessage,
            structuredMessage: this.getStructuredMessage(message, args)
        });
    }

    addAlert(type, message, ...args) {
        let formattedMessage = this.getFormattedMessage(message, ...args);

        this.messages.push({
            date: new Date(),
            message: { alert: { type: type, message: formattedMessage } },
            structuredMessage: {
                alert: { type, message: this.getStructuredMessage(message, args) }
            }
        });
    }

    getMessagesForClient(start = 0) {
        return this.messages
            .slice(start)
            .map(({ id, type, from, date, message }) =>
                type === 'chat' ? { id, type, from, date, message } : { date, message }
            );
    }

    getStructuredMessage(message, args) {
        let argList = args.map((arg) => {
            if (arg instanceof Spectator) {
                return { name: arg.name, argType: 'nonAvatarPlayer', role: arg.role };
            } else if (arg && arg.name && arg.argType === 'player') {
                return { name: arg.name, argType: arg.argType, role: arg.role };
            }

            return arg;
        });

        return Message.structured(message, ...argList);
    }

    formatMessage(format, args) {
        if (!format || typeof format !== 'string') {
            return '';
        }

        return Message.format(format, ...args);
    }
}

export default GameChat;
