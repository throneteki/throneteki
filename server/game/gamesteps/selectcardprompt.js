import UiPrompt from './uiprompt.js';
import CardSelector from '../CardSelector.js';

/**
 * General purpose prompt that asks the user to select 1 or more cards.
 *
 * The properties option object has the following properties:
 * numCards           - an integer specifying the number of cards the player
 *                      must select. Set to 0 if there is no limit on the num
 *                      of cards that can be selected.
 * multiSelect        - boolean that ensures that the selected cards are sent as
 *                      an array, even if the numCards limit is 1.
 * additionalButtons  - array of additional buttons for the prompt.
 * hideDoneButton     - when true, the done button is not shown.
 * doneButtonFirst    - when true, the done button is shown before the additional
 *                      buttons.
 * additionalControls - array of additional controls for the prompt.
 * activePromptTitle  - the title that should be used in the prompt for the
 *                      choosing player.
 * waitingPromptTitle - the title that should be used in the prompt for the
 *                      opponent players.
 * maxStat            - a function that returns the maximum value that cards
 *                      selected by the prompt cannot exceed. If not specified,
 *                      then no stat limiting is done on the prompt.
 * cardStat           - a function that takes a card and returns a stat value.
 *                      Used for prompts that have a maximum stat value.
 * cardCondition      - a function that takes a card and should return a boolean
 *                      on whether that card is elligible to be selected.
 * cardType           - a string or array of strings listing which types of
 *                      cards can be selected. Defaults to the list of draw
 *                      card types.
 * onSelect           - a callback that is called once all cards have been
 *                      selected. On single card prompts this is called as soon
 *                      as an elligible card is clicked. On multi-select prompts
 *                      it is called when the done button is clicked. If the
 *                      callback does not return true, the prompt is not marked
 *                      as complete.
 * onMenuCommand      - a callback that is called when one of the additional
 *                      buttons is clicked.
 * onCancel           - a callback that is called when the player clicks the
 *                      done button without selecting any cards.
 * canCancel          - when false, Done with nothing selected leaves the prompt
 *                      open unless manual mode is on. Defaults to allowing that
 *                      cancel.
 * cancelsWhenEmpty   - when true, Done with nothing selected cancels rather than
 *                      choosing nothing, so the button reads Cancel then.
 * cancelButton       - when true, a Cancel button is shown while cards are
 *                      selected, so the prompt can be cancelled part way through.
 * emptyDoneButton    - properties that replace the done button's while nothing is
 *                      selected, such as a different text, or a function that
 *                      returns them.
 * source             - what is at the origin of the user prompt, usually a card;
 *                      used to provide a default waitingPromptTitle, if missing
 * gameAction         - a string representing the game action to be checked on
 *                      target cards.
 * ordered            - an optional boolean indicating whether or not to display
 *                      the order of the selection during the prompt.
 * mustSelect         - an array of cards which must be selected.
 */
class SelectCardPrompt extends UiPrompt {
    constructor(game, choosingPlayer, properties) {
        super(game);

        properties = Object.assign(this.defaultProperties(), properties);

        this.numPlayers = this.game.getNumberOfPlayers();
        this.choosingPlayer = choosingPlayer;
        if (properties.source && !properties.waitingPromptTitle) {
            properties.waitingPromptTitle = 'Waiting for opponent to use ' + properties.source.name;
        }

        this.properties = properties;
        this.context = properties.context;
        this.selector = properties.selector || CardSelector.for(properties);
        this.selectedCards = [];
        this.mustSelect = properties.mustSelect || [];
        if (this.mustSelect.length > 0) {
            if (
                this.selector.hasReachedLimit(this.mustSelect, this.numPlayers, this.context) &&
                this.mustSelect.length > this.selector.numCards
            ) {
                this.onlyMustSelectMayBeChosen = true;
            } else {
                this.selectedCards = [...this.mustSelect];
                this.cannotUnselectMustSelect = true;
            }
        }
        this.activePromptTitleFunc =
            typeof properties.activePromptTitle === 'function'
                ? properties.activePromptTitle
                : () => properties.activePromptTitle;
        this.revealTargets = properties.revealTargets;
        this.revealFunc = null;
        this.savePreviouslySelectedCards();

        if (choosingPlayer.isFake) {
            this.complete();
        }
    }

    defaultProperties() {
        return {
            additionalButtons: [],
            onSelect: () => true,
            onMenuCommand: () => true,
            onCancel: () => true
        };
    }

    savePreviouslySelectedCards() {
        // TODO: This never actually saves the previously selected cards, as this.choosingPlayer.selectedCards is undefined
        this.previouslySelectedCards = this.choosingPlayer.selectedCards;
        this.choosingPlayer.clearSelectedCards();
        this.choosingPlayer.setSelectedCards(this.selectedCards);
    }

    continue() {
        if (!this.isComplete()) {
            this.highlightSelectableCards();
        }

        return super.continue();
    }

    highlightSelectableCards() {
        let selectableCards = this.game.allCards.filter((card) => {
            return this.checkCardCondition(card);
        });

        this.choosingPlayer.setSelectableCards(selectableCards);

        if (this.revealTargets && !this.revealFunc) {
            this.revealFunc = (card, player) =>
                player === this.choosingPlayer && player.getSelectableCards().includes(card);
            this.game.cardVisibility.addRule(this.revealFunc);
        }
    }

    activeCondition(player) {
        return player === this.choosingPlayer;
    }

    activePrompt() {
        return {
            selectCard: true,
            selectOrder: this.properties.ordered,
            selectToggle: this.selectionToggle(),
            selectFiresOnClick: this.selector.automaticFireOnSelect(),
            menuTitle:
                this.activePromptTitleFunc(this.context) ||
                this.selector.defaultActivePromptTitle(),
            buttons: this.getButtons(),
            controls: this.properties.additionalControls,
            promptTitle: this.properties.source ? this.properties.source.name : undefined
        };
    }

    selectionToggle() {
        const restricted =
            this.onlyMustSelectMayBeChosen ||
            (this.cannotUnselectMustSelect && this.mustSelect.length > 0);
        return this.selector.automaticFireOnSelect() || restricted
            ? undefined
            : this.selector.selectionToggle();
    }

    getButtons() {
        if (this.properties.hideDoneButton) {
            return this.properties.additionalButtons;
        }

        const buttons = this.properties.doneButtonFirst
            ? [this.getDoneButton(), ...this.properties.additionalButtons]
            : this.properties.additionalButtons.concat([this.getDoneButton()]);

        if (this.properties.cancelButton && this.selectedCards.length > 0 && this.canCancel()) {
            buttons.push({ text: 'Cancel', arg: 'cancel', cancel: true });
        }

        return buttons;
    }

    canCancel() {
        return this.properties.canCancel !== false || !!this.game.manualMode?.enabled;
    }

    getDoneButton() {
        if (!this.properties.cancelsWhenEmpty || this.selectedCards.length > 0) {
            const hasEnough = this.selector.hasEnoughSelected(
                this.selectedCards,
                this.numPlayers,
                this.context
            );
            const button = {
                text: this.properties.doneButtonText || 'Done',
                arg: 'done',
                done: true,
                disabled: !hasEnough && (this.selectedCards.length > 0 || !this.canCancel())
            };
            return this.selectedCards.length === 0
                ? { ...button, ...this.getEmptyDoneButton() }
                : button;
        }

        return {
            text: 'Cancel',
            arg: 'done',
            cancel: true,
            disabled: !this.canCancel()
        };
    }

    getEmptyDoneButton() {
        const emptyDoneButton = this.properties.emptyDoneButton;
        return typeof emptyDoneButton === 'function' ? emptyDoneButton() : emptyDoneButton;
    }

    waitingPrompt() {
        return { menuTitle: this.properties.waitingPromptTitle || 'Waiting for opponent' };
    }

    onCardClicked(player, card) {
        if (player !== this.choosingPlayer) {
            return false;
        }

        if (this.isBlockedOnlyByLimit(card)) {
            return true;
        }

        if (!this.checkCardCondition(card)) {
            return false;
        }

        if (!this.selectCard(card)) {
            return false;
        }

        if (
            this.selector.automaticFireOnSelect() &&
            this.selector.hasReachedLimit(this.selectedCards, this.numPlayers, this.context)
        ) {
            this.fireOnSelect();
        }
    }

    isBlockedOnlyByLimit(card) {
        return (
            !this.selectedCards.includes(card) &&
            !this.onlyMustSelectMayBeChosen &&
            this.selector.canTarget(card, this.context, this.selectedCards) &&
            this.selector.checkForSingleController(this.selectedCards, card) &&
            (this.selector.wouldExceedLimit(this.selectedCards, card, this.context) ||
                !this.selector.canAddToSelection(
                    this.selectedCards,
                    card,
                    this.numPlayers,
                    this.context
                ))
        );
    }

    checkCardCondition(card) {
        if (this.onlyMustSelectMayBeChosen && !this.mustSelect.includes(card)) {
            return false;
        }

        if (this.selectedCards.includes(card)) {
            return true;
        }

        return (
            this.selector.canTarget(card, this.context, this.selectedCards) &&
            this.selector.checkForSingleController(this.selectedCards, card) &&
            !this.selector.wouldExceedLimit(this.selectedCards, card, this.context)
        );
    }

    selectCard(card) {
        if (
            !this.selector.canAddToSelection(
                this.selectedCards,
                card,
                this.numPlayers,
                this.context
            ) &&
            !this.selectedCards.includes(card)
        ) {
            return false;
        }

        if (!this.selectedCards.includes(card)) {
            this.selectedCards.push(card);
        } else {
            // Don't allow must-select cards to be unselected.
            if (this.cannotUnselectMustSelect && this.mustSelect.includes(card)) {
                return false;
            }

            this.selectedCards = this.selectedCards.filter((selectedCard) => selectedCard !== card);

            // If unselecting this card makes other cards no longer selectable, then they need to be de-selected
            for (const remainingCard of this.selectedCards) {
                if (!this.selector.canTarget(remainingCard, this.context, this.selectedCards)) {
                    // toggle it to unselected
                    this.selectCard(remainingCard);
                }
            }
        }

        this.choosingPlayer.setSelectedCards(this.selectedCards);

        if (this.properties.onCardToggle) {
            this.properties.onCardToggle(this.choosingPlayer, card);
        }

        return true;
    }

    fireOnSelect() {
        let cardParam = this.selector.formatSelectParam(this.selectedCards);
        if (this.properties.onSelect(this.choosingPlayer, cardParam)) {
            this.complete();
        } else {
            this.clearSelection();
        }
    }

    onMenuCommand(player, arg) {
        if (player !== this.choosingPlayer) {
            return false;
        }

        if (arg === 'cancel' && this.properties.cancelButton) {
            if (this.selectedCards.length > 0 && this.canCancel()) {
                this.properties.onCancel(player);
                this.complete();
            }
            return;
        }

        if (arg !== 'done') {
            if (this.properties.onMenuCommand(player, arg)) {
                this.complete();
            }
            return;
        }

        if (this.selector.hasEnoughSelected(this.selectedCards, this.numPlayers, this.context)) {
            this.fireOnSelect();
        } else if (this.selectedCards.length === 0 && this.canCancel()) {
            this.properties.onCancel(player);
            this.complete();
        }
    }

    complete() {
        this.clearSelection();
        return super.complete();
    }

    clearSelection() {
        this.selectedCards = [];
        if (this.context) {
            this.context.selectedCards = [];
        }

        this.choosingPlayer.clearSelectedCards();
        this.choosingPlayer.clearSelectableCards();

        // Restore previous selections.
        this.choosingPlayer.setSelectedCards(this.previouslySelectedCards);

        if (this.revealTargets && this.revealFunc) {
            this.game.cardVisibility.removeRule(this.revealFunc);
            this.revealFunc = null;
        }
    }

    cancelStep() {
        // Explicitly complete the prompt and thus clear player selections if
        // the prompt is cancelled.
        this.complete();
    }

    getPlayer() {
        return this.choosingPlayer;
    }
}

export default SelectCardPrompt;
