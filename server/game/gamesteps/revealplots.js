import sample from 'lodash.sample';
import BaseStep from './basestep.js';
import FirstPlayerPrompt from './plot/firstplayerprompt.js';
import ChoosePlayerPrompt from './ChoosePlayerPrompt.js';
import SimpleStep from './simplestep.js';
import Event from '../event.js';
import RevealPlot from '../GameActions/RevealPlot.js';

class RevealPlots extends BaseStep {
    constructor(game, plots, parentEvent = null) {
        super(game);

        this.plots = plots;
        this.parentEvent = parentEvent;
        this.sampleFunc = sample;
    }

    continue() {
        for (let plot of this.plots) {
            this.game.addMessage('{0} reveals {1}', plot.controller, plot);
        }
        let event = this.generateEvent(this.plots);
        if (this.parentEvent) {
            this.parentEvent.thenAttachEvent(event);
        } else {
            this.game.resolveEvent(event);
        }
    }

    generateEvent(plots) {
        // General sequence:
        // * Simultaneously move each selected plot to the revealed location and
        //   discard the current active plot. This ensures plots are visible on
        //   the board before resolving them.
        // * Interrupts to plots being revealed
        // * Plot card persistent effects are activated
        // * Initiative is compared and first player chosen if a new round
        // * "When revealed" abilities are resolved
        // * Reactions to plots being revealed, plots being discarded
        const event = new Event('_TOP_LEVEL_REVEAL_', {}, () => {
            this.game.effectEngine.beginEffectChanges();
            this.game.effectEngine.revealingPlots = true;
        });
        for (const plot of plots) {
            event.addChildEvent(RevealPlot.createEvent({ card: plot, player: plot.controller }));
        }

        event.thenExecute(() => {
            event.thenAttachEvent(this.generateRevealEvent(plots));
            this.game.openInterruptWindowForAttachedEvents(event);
        });

        return event;
    }

    generateRevealEvent(plots) {
        let event = new Event('onPlotsRevealed', { plots: plots }, () => {
            this.game.addSimultaneousEffects(this.getPlotEffects(plots));
            this.game.effectEngine.revealingPlots = false;
            this.game.effectEngine.endEffectChanges();
            if (this.needsFirstPlayerChoice()) {
                this.game.raiseEvent('onCompareInitiative', { plots }, () => {
                    this.game.queueSimpleStep(() => this.determineInitiative());
                });
            }
        });

        for (let plot of plots) {
            let plotRevealedEvent = new Event('onPlotRevealed', { plot: plot });
            event.addChildEvent(plotRevealedEvent);
        }

        return event;
    }

    getPlotEffects(plots) {
        return plots.reduce((memo, plot) => {
            let effectProperties = plot.getPersistentEffects();
            let results = effectProperties.map((properties) => ({
                source: plot,
                properties: properties
            }));

            return memo.concat(results);
        }, []);
    }

    needsFirstPlayerChoice() {
        const players = this.game.getPlayers();
        return players.length > 0 && players.every((player) => !player.firstPlayer);
    }

    determineInitiative() {
        let result = { initiativeTied: false, powerTied: false, player: undefined };
        let playerInitiatives = this.game.getPlayers().map((player) => {
            return {
                player: player,
                initiative: player.getInitiative(),
                power: player.getTotalPower()
            };
        });
        result.values = playerInitiatives.map((p) => ({
            name: p.player.name,
            initiative: p.initiative,
            power: p.power
        }));
        let initiativeValues = playerInitiatives.map((p) => p.initiative);
        let highestInitiative = Math.max(...initiativeValues);
        result.potentialWinners = playerInitiatives.filter(
            (p) => p.initiative === highestInitiative
        );

        result.initiativeTied = result.potentialWinners.length > 1;

        if (result.initiativeTied) {
            this.game.initiativeTie = { chooser: undefined, values: result.values };
            this.game.chooseTieWinnerController('initiative', (choosingPlayer) => {
                if (!choosingPlayer) {
                    this.determineTieWinner(result);
                    return;
                }

                this.game.initiativeTie = {
                    chooser: choosingPlayer.name,
                    values: result.values
                };
                let prompt = new ChoosePlayerPrompt(this.game, choosingPlayer, {
                    condition: (player) =>
                        result.potentialWinners.map((pw) => pw.player).includes(player),
                    activePromptTitle: 'Choose player to win initiative',
                    waitingPromptTitle: 'Waiting for opponent to choose initiative winner',
                    onSelect: (chosenPlayer) => {
                        result.chosenBy = choosingPlayer;
                        result.player = chosenPlayer;
                        result.potentialWinners = result.potentialWinners.filter(
                            (p) => p.player === chosenPlayer
                        );

                        this.determineWinner(result);
                    },
                    onCancel: () => {
                        this.determineTieWinner(result);
                    }
                });

                this.game.queueStep(prompt);
            });
            // Still tied only if the player choosing left before they chose
            this.game.queueStep(
                new SimpleStep(this.game, () => {
                    if (this.game.initiativeTie) {
                        this.determineInitiative();
                    }
                })
            );
        } else {
            this.determineWinner(result);
        }
    }

    determineTieWinner(result) {
        let powerValues = result.potentialWinners.map((p) => p.power);
        let lowestPower = Math.min(...powerValues);
        result.potentialWinners = result.potentialWinners.filter((p) => p.power === lowestPower);

        this.determineWinner(result);
    }

    determineWinner(result) {
        this.game.initiativeTie = undefined;
        result.powerTied = result.potentialWinners.length > 1;

        if (!result.player && result.potentialWinners.length > 0) {
            result.player = this.sampleFunc(result.potentialWinners).player;
        }
        delete result.potentialWinners;
        this.initiativeResult = result;

        if (!result.player) {
            return false;
        }

        this.game.initiativeResult = {
            round: this.game.round,
            winner: result.player.name,
            values: result.values,
            initiativeTied: result.initiativeTied,
            powerTied: result.powerTied,
            chosenBy: result.chosenBy?.name
        };

        this.game.raiseEvent('onInitiativeDetermined', { winner: result.player }, (event) => {
            if (result.powerTied) {
                this.game.addMessage(
                    '{0} was randomly selected to win initiative because both initiative values and power were tied',
                    event.winner
                );
            } else if (result.initiativeTied) {
                if (result.chosenBy) {
                    this.game.addMessage(
                        '{0} has chosen {1} to win initiative because initiative values were tied and they choose the winner',
                        result.chosenBy,
                        event.winner
                    );
                } else {
                    this.game.addMessage(
                        '{0} won initiative because initiative values were tied but {0} had the lowest power',
                        event.winner
                    );
                }
            } else {
                this.game.addMessage('{0} won initiative', event.winner);
            }

            // Prompt for first player, allowing for dominance to re-determine if prompted player leaves
            this.game.queueStep(
                new FirstPlayerPrompt(this.game, event.winner, () =>
                    this.game.queueSimpleStep(() => this.determineInitiative())
                )
            );
        });
    }
}

export default RevealPlots;
