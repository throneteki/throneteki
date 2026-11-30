import React, { createContext, useContext } from 'react';
import MovablePanel from './MovablePanel';
import BoardSheet from './Adaptive/BoardSheet';

export const PopupHostContext = createContext('panel');

export const SheetContext = createContext(null);
export const useSheetLayout = () => useContext(SheetContext);

const PopupContainer = (props) => {
    const host = useContext(PopupHostContext);
    return host === 'sheet' ? <BoardSheet {...props} /> : <MovablePanel {...props} />;
};

export default PopupContainer;
