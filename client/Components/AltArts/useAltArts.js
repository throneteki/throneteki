import { useSelector } from 'react-redux';
import { useGetAltArtCollectionQuery } from '../../redux/middleware/api';

export const useAltArts = () => {
    const username = useSelector((state) => state.auth.user?.username);
    const query = useGetAltArtCollectionQuery(username, { skip: !username });

    return {
        ...query,
        username,
        owned: query.data?.owned ?? [],
        pending: query.data?.pending ?? []
    };
};

const noArts = {};
const artsInUseCache = new WeakMap();

const artsInUse = (collection) => {
    if (!collection) {
        return noArts;
    }

    if (!artsInUseCache.has(collection)) {
        artsInUseCache.set(
            collection,
            Object.fromEntries(
                collection.owned
                    .filter((art) => art.inUse)
                    .map((art) => [art.cardCode, art.publicId])
            )
        );
    }

    return artsInUseCache.get(collection);
};

// The art the logged-in player uses for a card, for screens outside games such as their decks
export const useOwnArt = (code) => {
    const username = useSelector((state) => state.auth.user?.username);
    const { art } = useGetAltArtCollectionQuery(username, {
        skip: !username,
        selectFromResult: ({ data }) => ({ art: artsInUse(data)[code] })
    });

    return art;
};
