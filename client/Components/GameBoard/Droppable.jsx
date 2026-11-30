import React, { useMemo } from 'react';
import classNames from 'classnames';

import { useDroppable } from '@dnd-kit/core';
import { ItemTypes } from '../../constants';
import { useUniqueId } from '@dnd-kit/utilities';
import { useDragSource, useDragType, useUnderTarget } from './dragStore';
import { canDrop as canDropOn } from './dropTargets';

const Droppable = ({
    className,
    children,
    source,
    rise,
    underCards = false,
    parentUuid,
    popup = false
}) => {
    const {
        isOver: isOverArea,
        active,
        setNodeRef
    } = useDroppable({
        id: useUniqueId(source),
        data: {
            source: source,
            parentUuid,
            popup
        }
    });

    const dragSource = useDragSource();
    const dragType = useDragType();
    const underTarget = useUnderTarget();
    const isOver = isOverArea && !underTarget;

    const canDrop = useMemo(() => {
        return active && canDropOn(dragSource, source, dragType);
    }, [active, dragSource, dragType, source]);

    const innerClass = classNames(
        'pointer-events-none absolute top-0 left-0 h-full w-full rounded-md opacity-50',
        underCards ? 'z-[199]' : 'z-[240]',
        {
            'bg-success': isOver && canDrop,
            'bg-danger':
                isOver && active?.data.type === ItemTypes.CARD && !canDrop && source !== dragSource,
            'bg-warning': !isOver && canDrop
        }
    );

    const dropClass = classNames(className, 'relative', { 'shift-smooth': rise });
    const style = useMemo(
        () => rise && { paddingTop: rise, marginTop: `calc(-1 * ${rise})` },
        [rise]
    );

    return (
        <div className={dropClass} style={style || undefined} ref={setNodeRef}>
            <div className={innerClass} />
            {children}
        </div>
    );
};

export default Droppable;
