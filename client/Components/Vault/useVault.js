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

export const altArtImageSrc = (publicId) => `/img/alt-arts/${publicId}.png`;

// The art the logged-in player uses for a card, for screens outside games such as their decks
export const useOwnArt = (code) => {
    const { owned } = useVault();

    return owned.find((art) => art.inUse && art.cardCode === code)?.publicId;
};
