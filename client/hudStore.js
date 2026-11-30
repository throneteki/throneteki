import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { normalizeHud } from './hud';

export const useHud = () => {
    const settings = useSelector((state) => state.auth.user?.settings);
    return useMemo(() => normalizeHud(settings), [settings]);
};
