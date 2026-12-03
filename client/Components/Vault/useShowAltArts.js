import { useSelector } from 'react-redux';

// Alt arts are on unless this viewer turned them off; it changes only what they see
export const useShowAltArts = () =>
    useSelector((state) => state.auth.user?.settings?.showAltArts !== false);

export const useShownArt = (art) => {
    const show = useShowAltArts();

    return show ? art : undefined;
};
