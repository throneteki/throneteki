import { useSelector } from 'react-redux';
import { useGetVaultQuery } from '../../redux/middleware/api';

export const useVault = () => {
    const username = useSelector((state) => state.auth.user?.username);
    const query = useGetVaultQuery(username, { skip: !username });

    return {
        ...query,
        username,
        owned: query.data?.owned ?? [],
        pending: query.data?.pending ?? []
    };
};

// A public id never contains a slash; the mock page uses whole addresses instead
export const altArtImageSrc = (publicId) =>
    publicId.includes('/') ? publicId : `/img/alt-arts/${publicId}.png`;

const noArts = {};
const artsInUseCache = new WeakMap();

const artsInUse = (vault) => {
    if (!vault) {
        return noArts;
    }

    if (!artsInUseCache.has(vault)) {
        artsInUseCache.set(
            vault,
            Object.fromEntries(
                vault.owned.filter((art) => art.inUse).map((art) => [art.cardCode, art.publicId])
            )
        );
    }

    return artsInUseCache.get(vault);
};

// The art the logged-in player uses for a card, for screens outside games such as their decks
export const useOwnArt = (code) => {
    const username = useSelector((state) => state.auth.user?.username);
    const { art } = useGetVaultQuery(username, {
        skip: !username,
        selectFromResult: ({ data }) => ({ art: artsInUse(data)[code] })
    });

    return art;
};
