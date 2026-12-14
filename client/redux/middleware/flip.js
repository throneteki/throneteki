import { captureCards } from '../../flip';
import { receiveGameState } from '../reducers/lobby';

const flipMiddleware = (store) => (next) => (action) => {
    if (receiveGameState.match(action)) {
        captureCards(store.getState().lobby.currentGame, action.payload.game);
    }

    return next(action);
};

export default flipMiddleware;
