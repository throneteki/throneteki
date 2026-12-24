import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import { useGetBlockListQuery } from '../../redux/middleware/api';

export const blockedNamesFrom = (blockList, formerNames) => {
    const names = (blockList || []).filter(Boolean).map((name) => name.toLowerCase());

    return new Set([...names, ...names.flatMap((name) => formerNames?.[name] || [])]);
};

export const useBlockedNames = () => {
    const username = useSelector((state) => state.auth.user?.username);
    const { data } = useGetBlockListQuery(username, { skip: !username });
    const blockList = username ? data?.data : undefined;
    const formerNames = useSelector((state) => state.lobby.blockedFormerNames);

    return useMemo(() => blockedNamesFrom(blockList, formerNames), [blockList, formerNames]);
};
