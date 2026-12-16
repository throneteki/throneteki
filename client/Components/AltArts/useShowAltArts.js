import { useSelector } from 'react-redux';

export const useShowAltArts = () =>
    useSelector((state) => state.auth.user?.settings?.showAltArts !== false);

export const useShownArt = (art) => {
    const show = useShowAltArts();

    return show ? art : undefined;
};
