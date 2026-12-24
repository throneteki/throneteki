import EventEmitter from 'events';
import { createRedisClient } from '../redisClient.js';
import config from 'config';
import logger from '../log.js';
import { spawnSync } from 'child_process';
import { detectBinary } from '../util.js';

class GameSocket extends EventEmitter {
    constructor(configService, listenAddress, protocol, version) {
        super();

        this.configService = configService;
        this.listenAddress = listenAddress;
        this.protocol = protocol;
        this.version = version;
        this.isDraining = false;

        this.nodeName = process.env.SERVER || configService.getValue('nodeIdentity');

        this.keyPrefix = configService.getValue('redisKeyPrefix');
        const options = { waitForever: true };
        this.subscriber = createRedisClient(configService, this.onError, options);
        this.publisher = createRedisClient(configService, this.onError, options);

        const onMessage = (msg, channel) => this.onMessage(channel, msg);
        const allNodes = `${this.keyPrefix}:allnodes`;
        Promise.all([
            this.subscriber.subscribe(`${this.keyPrefix}:${this.nodeName}`, onMessage),
            this.subscriber.subscribe(allNodes, onMessage)
        ])
            .then(() => {
                this.onConnect(allNodes);
                // Say hello again after Redis comes back, so the lobby relearns this node
                this.subscriber.on('ready', () => this.onConnect(allNodes));
            })
            .catch(this.onError);
    }

    send(command, arg) {
        let data = '';

        try {
            data = JSON.stringify({
                command: command,
                arg: arg,
                identity: this.nodeName
            });
        } catch (err) {
            logger.error('Failed to stringify node data %s', err);
            for (let obj of Object.values(detectBinary(arg))) {
                logger.error(`Path: ${obj.path}, Type: ${obj.type}`);
            }

            return;
        }

        this.publisher.publish(`${this.keyPrefix}:nodemessage`, data).catch(this.onError);
    }

    onError(err) {
        logger.error('Redis error: %s', err);
    }

    onConnect(channel) {
        if (channel === `${this.keyPrefix}:allnodes`) {
            this.emit('onGameSync', this.onGameSync.bind(this));
        }
    }

    onGameSync(games) {
        const helloData = {
            maxGames: this.isDraining ? 0 : config.maxGames, // Report 0 capacity when draining
            version: this.version,
            port:
                process.env.NODE_ENV === 'production'
                    ? 80
                    : process.env.PORT || config.socketioPort,
            protocol: this.protocol,
            games: games,
            draining: this.isDraining
        };

        if (this.listenAddress) {
            helloData.address = this.listenAddress;
        }

        this.send('HELLO', helloData);
    }

    setDraining(draining) {
        if (this.isDraining !== draining) {
            this.isDraining = draining;
            logger.info(`Node draining status changed to: ${draining}`);

            this.emit('onGameSync', this.onGameSync.bind(this));
        }
    }

    onMessage(channel, msg) {
        channel = channel.replace(`${this.keyPrefix}:`, '');
        if (channel !== 'allnodes' && channel !== this.nodeName) {
            logger.warn(`Message '${msg}' received for unknown channel ${channel}`);
            return;
        }

        let message;
        try {
            message = JSON.parse(msg);
        } catch (err) {
            logger.info(
                `Error decoding redis message. Channel ${channel}, message '${msg}' %o`,
                err
            );
            return;
        }

        switch (message.command) {
            case 'PING':
                this.send('PONG');
                break;
            case 'STARTGAME':
                this.emit('onStartGame', message.arg);
                break;
            case 'SPECTATOR':
                this.emit('onSpectator', message.arg.game, message.arg.user);
                break;
            case 'CONNECTFAILED':
                this.emit('onFailedConnect', message.arg.gameId, message.arg.username);
                break;
            case 'CLOSEGAME':
                this.emit('onCloseGame', message.arg.gameId);
                break;
            case 'CARDDATA':
                this.emit('onCardData', message.arg);
                break;
            case 'PROBLEMREPORTSAVED':
                this.emit('onProblemReportSaved', message.arg.gameId, message.arg.reportId);
                break;
            case 'PROBLEMREPORTFAILED':
                this.emit('onProblemReportFailed', message.arg.gameId);
                break;
            case 'REMOVESPECTATOR':
                this.emit('onRemoveSpectator', message.arg.gameId, message.arg.username);
                break;
            case 'CHATBAN':
                this.emit('onChatBan', message.arg.username, message.arg.chatBanned);
                break;
            case 'REPORTRESULT':
                this.emit('onReportResult', message.arg);
                break;
            case 'LOBBYHELLO':
                this.emit('onGameSync', this.onGameSync.bind(this));
                break;
            case 'RESTART':
                logger.error('Got told to restart, executing pm2 restart..');
                spawnSync('pm2', ['restart', this.nodeName]);
                break;
        }
    }
}

export default GameSocket;
