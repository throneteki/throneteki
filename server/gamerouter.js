import { createRedisClient } from './redisClient.js';
import logger from './log.js';
import EventEmitter from 'events';
import ServiceFactory from './services/ServiceFactory.js';
import { detectBinary } from './util.js';

class GameRouter extends EventEmitter {
    constructor() {
        super();

        let configService = ServiceFactory.configService();

        this.workers = {};
        this.gameService = ServiceFactory.gameService();
        this.problemReportService = ServiceFactory.problemReportService();

        this.keyPrefix = configService.getValue('redisKeyPrefix');
        const options = { waitForever: true };
        this.subscriber = createRedisClient(configService, this.onError, options);
        this.publisher = createRedisClient(configService, this.onError, options);

        const sayHello = () => this.sendCommand('allnodes', 'LOBBYHELLO');
        this.subscriber
            .subscribe(`${this.keyPrefix}:nodemessage`, (msg, channel) =>
                this.onMessage(channel, msg)
            )
            .then(() => {
                sayHello();
                // Say hello again after Redis comes back, so the nodes report their games
                this.subscriber.on('ready', sayHello);
            })
            .catch(this.onError);

        setInterval(this.checkTimeouts.bind(this), 1000 * 60);
        const problemReportCleanup = setInterval(
            () =>
                this.problemReportService
                    .deleteExpired()
                    .catch((error) =>
                        logger.error('Unable to clean up expired problem reports %s', error)
                    ),
            60 * 60 * 1000
        );
        problemReportCleanup.unref?.();
    }

    onError(err) {
        logger.error('Redis error: %s', err);
    }

    // External methods
    startGame(game) {
        let node = this.getNextAvailableGameNode();

        if (!node) {
            logger.error('Could not find new node for game');
            return;
        }

        this.gameService.create(game.getSaveState());

        node.numGames++;

        this.sendCommand(node.identity, 'STARTGAME', game.getStartGameDetails());
        return node;
    }

    addSpectator(game, user) {
        // The node only needs to know which game; the pending game holds full user records
        this.sendCommand(game.node.identity, 'SPECTATOR', { game: { id: game.id }, user: user });
    }

    getNextAvailableGameNode() {
        if (Object.values(this.workers).length === 0) {
            return undefined;
        }

        var returnedWorker = undefined;

        for (const worker of Object.values(this.workers)) {
            // Skip workers that are at capacity, disabled, disconnected, or draining
            if (
                worker.numGames >= worker.maxGames ||
                worker.disabled ||
                worker.disconnected ||
                worker.draining
            ) {
                continue;
            }

            if (!returnedWorker || returnedWorker.numGames > worker.numGames) {
                returnedWorker = worker;
            }
        }

        return returnedWorker;
    }

    getNodeStatus() {
        return Object.values(this.workers).map((worker) => {
            return {
                name: worker.identity,
                numGames: worker.numGames,
                status: worker.disconnected
                    ? 'disconnected'
                    : worker.disabled
                      ? 'disabled'
                      : worker.draining
                        ? 'draining'
                        : 'active',
                version: worker.version,
                draining: worker.draining || false
            };
        });
    }

    disableNode(nodeName) {
        let worker = this.workers[nodeName];
        if (!worker) {
            return false;
        }

        worker.disabled = true;

        return true;
    }

    enableNode(nodeName) {
        let worker = this.workers[nodeName];
        if (!worker) {
            return false;
        }

        worker.disabled = false;

        return true;
    }

    toggleNode(nodeName) {
        let worker = this.workers[nodeName];
        if (!worker) {
            return false;
        }

        worker.disabled = !worker.disabled;

        return true;
    }

    restartNode(nodeName) {
        let worker = this.workers[nodeName];
        if (!worker) {
            return false;
        }

        this.sendCommand(nodeName, 'RESTART', {});

        return true;
    }

    notifyFailedConnect(game, username) {
        if (!game.node) {
            return;
        }

        this.sendCommand(game.node.identity, 'CONNECTFAILED', {
            gameId: game.id,
            username: username
        });
    }

    closeGame(game) {
        if (!game.node) {
            return;
        }

        this.sendCommand(game.node.identity, 'CLOSEGAME', { gameId: game.id });
    }

    removeSpectator(game, username) {
        if (!game.node) {
            return;
        }

        this.sendCommand(game.node.identity, 'REMOVESPECTATOR', { gameId: game.id, username });
    }

    setChatBanned(username, chatBanned, nodeName = 'allnodes') {
        this.sendCommand(nodeName, 'CHATBAN', { username, chatBanned });
    }

    sendReportResult(nodeName, requestId, result) {
        this.sendCommand(nodeName, 'REPORTRESULT', { requestId, ...result });
    }

    // Events
    onMessage(channel, msg) {
        channel = channel.replace(`${this.keyPrefix}:`, '');
        if (channel !== 'nodemessage') {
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

        const identity = message.identity;
        let worker = this.workers[identity];

        // Its games were cleared from the lobby when it timed out, so it is asked for them again
        if (worker && worker.disconnected) {
            logger.info(`Worker ${identity} came back`);
            worker.disconnected = false;
            if (message.command !== 'HELLO') {
                this.sendCommand(identity, 'LOBBYHELLO');
            }
        }

        if (!worker && message.command !== 'HELLO') {
            logger.info(`Message from unknown worker ${identity}, asking it to say hello`);
            this.sendCommand(identity, 'LOBBYHELLO');
        }

        switch (message.command) {
            case 'HELLO':
                this.emit('onWorkerStarted', identity);
                if (this.workers[identity]) {
                    logger.info(`Worker ${identity} was already known, presume reconnected`);
                    this.workers[identity].disconnected = false;
                }

                this.workers[identity] = {
                    identity: identity,
                    numGames: 0,
                    ...message.arg,
                    // Nodes say hello again whenever Redis reconnects, which must not undo an admin's disable
                    disabled: !!this.workers[identity]?.disabled
                };
                worker = this.workers[identity];

                this.emit('onNodeReconnected', identity, message.arg.games);

                worker.numGames = message.arg.games.length;

                break;
            case 'PONG':
                if (worker) {
                    worker.pingSent = undefined;
                } else {
                    logger.error('PONG received for unknown worker');
                }
                break;
            case 'GAMEOVER':
                this.gameService.update(message.arg.game);
                break;
            case 'REMATCH':
                this.gameService.update(message.arg.game);

                if (worker) {
                    worker.numGames--;
                } else {
                    logger.error('Got close game for non existant worker %s', identity);
                }

                this.emit('onGameRematch', message.arg.game);

                break;
            case 'GAMECLOSED':
                if (worker) {
                    worker.numGames--;
                } else {
                    logger.error('Got close game for non existant worker %s', identity);
                }

                this.emit('onGameClosed', message.arg.game);

                break;
            case 'PLAYERLEFT':
                if (!message.arg.spectator) {
                    this.gameService.update(message.arg.game);
                }

                this.emit('onPlayerLeft', message.arg.gameId, message.arg.player);

                break;
            case 'REPORTPROBLEM':
                if (!worker || !message.arg?.gameId || !message.arg?.report?.id) {
                    logger.warn('Invalid problem report received from worker %s', identity);
                    break;
                }

                this.saveProblemReport(identity, message.arg);
                break;
            case 'REPORT':
                if (!worker || typeof message.arg?.requestId !== 'string') {
                    logger.warn('Invalid report received from worker %s', identity);
                    break;
                }

                this.emit('onReport', identity, message.arg);
                break;
        }

        if (worker) {
            worker.lastMessage = Date.now();
        }
    }

    saveProblemReport(identity, { gameId, report }) {
        this.problemReportService
            .create(report)
            .then(() => {
                this.sendCommand(identity, 'PROBLEMREPORTSAVED', { gameId, reportId: report.id });
            })
            .catch((error) => {
                logger.error('Unable to save problem report %s', error);
                this.sendCommand(identity, 'PROBLEMREPORTFAILED', { gameId });
            });
    }

    // Internal methods
    sendCommand(channel, command, arg = {}) {
        let object = {
            command: command,
            arg: arg
        };

        let objectStr = '';
        try {
            objectStr = JSON.stringify(object);
        } catch (err) {
            logger.error('Failed to stringify node data %s', err);
            for (let obj of Object.values(detectBinary(arg))) {
                logger.error(`Path: ${obj.path}, Type: ${obj.type}`);
            }

            return;
        }

        this.publisher.publish(`${this.keyPrefix}:${channel}`, objectStr).catch(this.onError);
    }

    checkTimeouts() {
        var currentTime = Date.now();
        const pingTimeout = 1 * 60 * 1000;
        const disconnectedTimeout = 2 * 60 * 1000;

        for (const worker of Object.values(this.workers)) {
            if (worker.disconnected) {
                if (currentTime - worker.disconnectedAt > disconnectedTimeout) {
                    logger.info('removing worker %s after being disconnected', worker.identity);
                    delete this.workers[worker.identity];
                }

                continue;
            }

            if (worker.pingSent && currentTime - worker.pingSent > pingTimeout) {
                logger.info('worker %s timed out', worker.identity);
                worker.disconnected = true;
                worker.disconnectedAt = currentTime;
                this.emit('onWorkerTimedOut', worker.identity);
            } else if (!worker.pingSent) {
                if (currentTime - worker.lastMessage > pingTimeout) {
                    worker.pingSent = currentTime;
                    this.sendCommand(worker.identity, 'PING');
                }
            }
        }
    }
}

export default GameRouter;
