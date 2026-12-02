import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SheetContext } from '../PopupContainer';
import { defaultLayout, sheetKeyOf, sheetStore, slideTime, useSheetState } from './sheetStore';
import { useDragSource } from '../dragStore';

const plotSources = ['plot deck', 'revealed plots'];
const ignoreEvent = { preventDefault: () => {}, stopPropagation: () => {} };

let parking = null;
const parkingSpot = () => {
    if (!parking?.isConnected) {
        parking = document.createElement('div');
        parking.style.cssText =
            'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(parking);
    }
    return parking;
};

const BoardSheet = ({
    open,
    id,
    side,
    name,
    title: fullTitle,
    pileTitle,
    playerName,
    onCloseClick,
    prompting,
    children
}) => {
    const sheetId = `${name}:${id ?? side}`;
    const key = sheetKeyOf({ playerName, side });
    const title = pileTitle ?? fullTitle;
    const closeRef = useRef(onCloseClick);
    closeRef.current = onCloseClick;
    const details = { side, name, title, playerName, prompting, seat: id ?? side };
    const detailsRef = useRef(details);
    detailsRef.current = details;
    const { sheets, contentNodes, layouts } = useSheetState();
    const active = sheets[key];
    const contentNode = contentNodes[key];
    const layout = layouts[key] ?? defaultLayout;

    useLayoutEffect(() => {
        if (!open) {
            return;
        }
        sheetStore.show({
            id: sheetId,
            key,
            ...detailsRef.current,
            close: () => closeRef.current?.(ignoreEvent)
        });
        return () => sheetStore.hide(sheetId);
    }, [open, sheetId, key]);

    useLayoutEffect(() => {
        if (open) {
            sheetStore.update(sheetId, { side, name, title, playerName, prompting });
        }
    }, [open, sheetId, side, name, title, playerName, prompting]);

    const shownNow = open && active?.id === sheetId;
    const wasShown = useRef(false);
    const lingerTimer = useRef(null);
    const [lingering, setLingering] = useState(false);
    useLayoutEffect(() => {
        if (shownNow) {
            wasShown.current = true;
            clearTimeout(lingerTimer.current);
            setLingering(false);
        } else if (wasShown.current && !open) {
            wasShown.current = false;
            setLingering(true);
            lingerTimer.current = setTimeout(() => setLingering(false), slideTime);
        }
    }, [shownNow, open]);
    useEffect(() => () => clearTimeout(lingerTimer.current), []);

    // A card carried out of this pile while another pile opens in the sheet keeps its element in the page, parked
    // out of sight, as the touch that carries it is tied to that element
    const dragSource = useDragSource();
    const [carrying, setCarrying] = useState(false);
    useLayoutEffect(() => {
        if (!dragSource) {
            setCarrying(false);
        } else if (shownNow && dragSource === name) {
            setCarrying(true);
        }
    }, [dragSource, shownNow, name]);

    const [holder] = useState(() => document.createElement('div'));
    const placement =
        contentNode && (shownNow || (lingering && !active)) ? 'sheet' : carrying ? 'parked' : null;
    useLayoutEffect(() => {
        if (placement === 'sheet') {
            contentNode.appendChild(holder);
        } else if (placement === 'parked') {
            parkingSpot().appendChild(holder);
        } else {
            holder.remove();
        }
    }, [placement, contentNode, holder]);
    useEffect(() => () => holder.remove(), [holder]);

    const plots = plotSources.includes(name);
    const context = useMemo(() => ({ ...layout, plots }), [layout, plots]);

    if (!placement) {
        return null;
    }
    return createPortal(
        <SheetContext.Provider value={context}>{children}</SheetContext.Provider>,
        holder
    );
};

export default BoardSheet;
