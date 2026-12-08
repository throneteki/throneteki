import UiPrompt from './uiprompt.js';

/**
 * General purpose menu prompt. By specifying a context object, the buttons in
 * the active prompt can call the corresponding method on the context object.
 * Methods on the contact object should return true in order to complete the
 * prompt.
 *
 * The properties option object may contain the following:
 * activePrompt       - the full prompt to display for the prompted player.
 * waitingPromptTitle - the title to display for opponents.
 * source             - what is at the origin of the user prompt, usually a card;
 *                      used to provide a default waitingPromptTitle, if missing
 * hideSourceFromOpponents - boolean that indicates whether an opponent should be
 *                      able to see the card a player is using.
 * beforeInitiation   - boolean that indicates the player is choosing whether or how to
 *                      use a card, so nothing has been initiated yet: their card clicks
 *                      do nothing until they answer, so a second click doesn't open
 *                      another prompt, and opponents keep the prompt they had, so they
 *                      can't tell which card is being considered.
 * previewCards       - cards to show as selectable to the prompted player while the menu is
 *                      open, such as the legal targets of the action they are choosing whether
 *                      to use.
 */
class MenuPrompt extends UiPrompt {
    constructor(game, player, context, properties) {
        super(game);
        this.player = player;
        this.context = context;

        if (
            properties.source &&
            !properties.waitingPromptTitle &&
            !properties.hideSourceFromOpponents
        ) {
            properties.waitingPromptTitle = 'Waiting for opponent to use ' + properties.source.name;
        }

        this.properties = properties;

        if (player.isFake) {
            this.complete();
        }
    }

    activeCondition(player) {
        return player === this.player;
    }

    activePrompt() {
        if (this.properties.previewCards) {
            this.player.setSelectableCards(this.properties.previewCards);
        }

        let promptTitle =
            this.properties.promptTitle ||
            (this.properties.source ? this.properties.source.name : undefined);

        return Object.assign({ promptTitle: promptTitle }, this.properties.activePrompt);
    }

    waitingPrompt() {
        return { menuTitle: this.properties.waitingPromptTitle || 'Waiting for opponent' };
    }

    onMenuCommand(player, arg, method) {
        if (player !== this.player) {
            return false;
        }

        const methodButton = this.getButton(method, arg);
        const controlMethod = (this.properties.activePrompt.controls || []).some(
            (control) => control.method === method
        );
        if (
            !this.context[method] ||
            (this.properties.activePrompt.buttons && !methodButton && !controlMethod)
        ) {
            return false;
        }

        let contextArg = arg;
        if (methodButton && methodButton.card && methodButton.mapCard) {
            contextArg = methodButton.card;
        }

        if (this.context[method](player, contextArg, method)) {
            this.complete();
        }

        return true;
    }

    onCardClicked(player) {
        return !!this.properties.beforeInitiation && player === this.player;
    }

    getButton(method, arg) {
        return (
            this.properties.activePrompt.buttons &&
            this.properties.activePrompt.buttons.find(
                (button) =>
                    button.method === method && (!button.mapCard || button.card.uuid === arg)
            )
        );
    }

    onCompleted() {
        if (this.properties.previewCards) {
            this.player.clearSelectableCards();
        }
    }

    getPlayer() {
        return this.player;
    }

    getPromptablePlayers() {
        return this.properties.beforeInitiation ? [this.player] : super.getPromptablePlayers();
    }
}

export default MenuPrompt;
