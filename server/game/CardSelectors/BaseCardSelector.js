import CardMatcher from '../CardMatcher.js';

/**
 * Base class that represents card selection requirements and the behaviours of
 * their associated prompts.
 */
class BaseCardSelector {
    /**
     * @param {Object} properties
     * @param {Function} properties.cardCondition
     * function that takes a potential card and the ability context and returns
     * whether that card is selectable.
     * @param {(string|string[])} properties.cardType
     * either a string or array of strings indicating the type of cards allowed
     * to be selected.
     * @param {string} properties.gameAction
     * the game action checked for immunity purposes on potential target cards.
     * @param {Function} properties.gameActionFilter
     * optional function that takes a potential selection (shaped as the selector's value, so a
     * card or an array of cards) and the ability context, and returns whether the ability's game
     * action could change the game state if it were chosen.
     * @param {boolean} properties.singleController
     * indicates that all cards selected must belong to the same controller.
     * @param {boolean} properties.isCardEffect
     * indicates whether the selector is part of a card effect and thus should
     * check for card immunity
     * @param {boolean} properties.referential
     * indicates that the target is referential (FAQ 2.3): immunity and the game action do not
     * restrict it, but restrictions on targeting it still do
     */
    constructor(properties) {
        this.cardCondition = CardMatcher.createMatcher(properties.cardCondition);
        this.isCardAttributeAccessed = CardMatcher.createCardAttributeAnalyzer(
            properties.cardCondition
        );
        this.cardType = properties.cardType;
        this.gameAction = properties.gameAction;
        this.gameActionFilter = properties.gameActionFilter;
        this.singleController = properties.singleController;
        this.isCardEffect = properties.isCardEffect;
        this.referential = !!properties.referential;
        this.optional = !!properties.optional;
        this.ifAble = !!properties.ifAble;

        if (!Array.isArray(properties.cardType)) {
            this.cardType = [properties.cardType];
        }
    }

    /**
     * Returns whether the specified card can be targeted.
     * @param {BaseCard} card
     * @param {AbilityContext} context
     * @param {Array} selectedCards
     * @returns {boolean}
     */
    canTarget(card, context, selectedCards) {
        if (context) {
            context.selectedCards = selectedCards || [];
        }

        return (
            this.cardType.includes(card.getType()) &&
            this.cardCondition(card, context) &&
            this.isAllowedForGameAction(card, context) &&
            (!this.gameActionFilter ||
                this.gameActionFilter(this.formatSelectParam([card]), context))
        );
    }

    isAllowedForGameAction(card, context) {
        if (this.referential) {
            return card.allowGameAction('target', context, { ignoreImmunity: true });
        }
        return (
            !this.isCardEffect ||
            (card.allowGameAction('target', context) && card.allowGameAction(this.gameAction))
        );
    }

    /**
     * Returns a list of cards that can be targeted by this selector.
     * @param {AbilityContext} context
     * @returns {BaseCard[]}
     */
    getEligibleTargets(context) {
        return context.game.allCards.filter((card) => this.canTarget(card, context));
    }

    /**
     * Returns whether this selector requires proof that the chosen card is a valid target.
     *  @param {AbilityContext} context
     *  @returns {boolean}
     */
    requiresTargetValidation(context) {
        return this.getEligibleTargets(context).some((card) =>
            this.isCardAttributeAccessed(card, context)
        );
    }

    /**
     * Returns whether enough cards have been selected to fulfill the conditions
     * of the prompt.
     * @param {BaseCard[]} selectedCards
     * the currently selected cards
     * @param {integer} numPlayers
     * the number of players in the game
     * @param {AbilityContext} context
     * the context of the prompt, if able
     * @returns {boolean}
     */
    hasEnoughSelected(selectedCards) {
        return this.optional || selectedCards.length > 0;
    }

    /**
     * Returns whether there are enough valid cards to fulfill the condition of
     * the prompt.
     * @param {AbilityContext} context
     * @returns {boolean}
     */
    hasEnoughTargets(context) {
        return this.optional || context.game.allCards.some((card) => this.canTarget(card, context));
    }

    /**
     * Returns the default title used for this selector when prompting players.
     * @returns {string}
     */
    defaultActivePromptTitle() {
        return 'Select characters';
    }

    /**
     * Returns whether a prompt using this selector should automatically complete
     * once enough cards have been selected.
     * @returns {boolean}
     */
    automaticFireOnSelect() {
        return false;
    }

    // For the client's prediction: { limit }, {} for no limit, { replace: true }, or undefined when it can't tell
    selectionToggle() {
        return undefined;
    }

    /**
     * Returns whether adding the specified card to the current selection would
     * take the selector beyond the limits it imposes (be they the number of cards,
     * a max aggregated stat, or other criteria).
     * @param {BaseCard[]} selectedCards
     * an array of the currently selected cards
     * @param {BaseCard} card
     * the new card being considered for selection
     * @returns {boolean}
     */
    wouldExceedLimit() {
        return false;
    }

    /**
     * Returns whether the selector has reached its limit (number of cards, max
     * aggregate stat, etc) given the currently selected cards.
     * @param {BaseCard[]} selectedCards
     * @param {integer} numPlayers
     * @returns {boolean}
     */
    hasReachedLimit() {
        return false;
    }

    /**
     * Returns whether another card can be added to the currently selected cards without going
     * over the selector's limit.
     * @param {BaseCard[]} selectedCards
     * @param {BaseCard} card
     * @param {integer} numPlayers
     * @returns {boolean}
     */
    canAddToSelection(selectedCards, card, numPlayers, context) {
        return !this.hasReachedLimit(selectedCards, numPlayers, context);
    }

    /**
     * Takes an array of cards and returns them in the proper format to send to
     * onSelect handlers for the prompt. By default, it just returns the array.
     * @param {BaseCard[]} cards
     * @returns {*}
     */
    formatSelectParam(cards) {
        return cards;
    }

    /**
     * Returns whether the specified card can be targeted if the singleController
     * flag is set.
     * @param {BaseCard[]} selectedcards
     * @param {BaseCard} card
     * @returns {boolean}
     */
    checkForSingleController(selectedCards, card) {
        if (!this.singleController || (selectedCards || []).length === 0) {
            return true;
        }

        return card.controller === selectedCards[0].controller;
    }

    /**
     * Returns whether this selection can be rejected when the choosing player decides
     * to cancel the selection entirely.
     * @param {AbilityContext} context
     * @returns {boolean}
     */
    rejectAllowed() {
        return this.ifAble;
    }
}

export default BaseCardSelector;
