import reducer, { blockedPlayerRenamed } from '../../client/redux/reducers/lobby.js';
import { blockedNamesFrom } from '../../client/Components/Reports/useBlockedNames.js';

describe('blockedFormerNames', function () {
    it('keeps every earlier name of a blocked player who is renamed more than once', function () {
        let state = reducer(undefined, { type: 'init' });
        state = reducer(state, blockedPlayerRenamed({ from: 'rude', to: 'nicer' }));
        state = reducer(state, blockedPlayerRenamed({ from: 'nicer', to: 'nicest' }));

        expect(state.blockedFormerNames).toEqual({ nicest: ['nicer', 'rude'] });
    });

    it("hides chat still on screen under a blocked player's old names", function () {
        expect(blockedNamesFrom(['Nicest'], { nicest: ['nicer', 'rude'] })).toEqual(
            new Set(['nicest', 'nicer', 'rude'])
        );
    });
});
