// A player is waited on alone while they have the only active prompt. The wait starts again only when
// one of their own commands moves the game on, by changing their prompt or adding to the game log.
class InactivityHandler {
    constructor(game, { reportSeconds = 3 * 60 } = {}) {
        this.game = game;
        this.reportSeconds = reportSeconds;
        this.waits = new Map();
        this.reports = [];
    }

    noteCommand(player) {
        this.command = {
            player,
            promptId: player.promptState.promptId,
            messageCount: this.game.gameChat.messages.length
        };
    }

    update(now = Date.now()) {
        const command = this.command;
        this.command = undefined;

        const waitedOn = this.game.isGameOver
            ? []
            : this.game.getPlayers().filter((player) => this.isWaitedOnAlone(player));
        for (const player of this.waits.keys()) {
            if (!waitedOn.includes(player)) {
                const ended = this.game.isGameOver
                    ? 'game over'
                    : command?.player === player
                      ? 'acted'
                      : 'moved on';
                this.finish(player, ended, now);
            }
        }

        for (const player of waitedOn) {
            const movedOn =
                command?.player === player &&
                (player.promptState.promptId !== command.promptId ||
                    this.game.gameChat.messages.length > command.messageCount);
            if (movedOn) {
                this.finish(player, 'acted', now);
            }

            if (!this.waits.has(player)) {
                this.waits.set(player, { since: now });
            }
        }
    }

    isWaitedOnAlone(player) {
        return (
            player.promptState.isActivePrompt &&
            this.game.getOpponents(player).every((opponent) => !opponent.promptState.isActivePrompt)
        );
    }

    waitedFor(player, now = Date.now()) {
        const wait = this.waits.get(player);
        return wait ? now - wait.since : 0;
    }

    finish(player, ended, now = Date.now()) {
        const waited = this.waitedFor(player, now);
        this.waits.delete(player);

        if (waited >= this.reportSeconds * 1000) {
            this.reports.push({
                player: player.name,
                waited,
                ended,
                disconnectedFor: this.game.disconnectHandler.disconnectedFor(player, now)
            });
        }
    }

    finishAll(ended, now = Date.now()) {
        for (const player of [...this.waits.keys()]) {
            this.finish(player, ended, now);
        }
    }

    takeReports() {
        const reports = this.reports;
        this.reports = [];

        return reports;
    }
}

export default InactivityHandler;
