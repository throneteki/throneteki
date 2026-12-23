import GameActions from '../GameActions/index.js';

class StandAndRemoveFromChallengeCost {
    constructor() {
        this.name = 'standAndRemoveFromChallenge';
    }

    isEligible(card) {
        return (
            GameActions.standCard({ card }).allow() &&
            GameActions.removeFromChallenge({ card }).allow()
        );
    }

    pay(cards, context) {
        context.game.resolveGameAction(
            GameActions.simultaneously(
                cards.flatMap((card) => [
                    GameActions.standCard({ card }),
                    GameActions.removeFromChallenge({ card })
                ])
            )
        );
    }
}

export default StandAndRemoveFromChallengeCost;
