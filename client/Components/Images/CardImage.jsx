import React, { forwardRef, useMemo } from 'react';
import classNames from 'classnames';
import CardFace from './CardFace';
import { cardBoxClass, resolveImageScale } from '../../cardScale';

const CardImage = forwardRef(function CardImage(
    {
        code,
        art,
        full = false,
        type,
        orientation = 'vertical',
        className,
        size,
        disableSkeleton = false,
        onLoad,
        onError,
        onSlow
    },
    ref
) {
    const scale = size === undefined ? null : resolveImageScale(size);
    const style = useMemo(() => (scale === null ? undefined : { '--card-scale': scale }), [scale]);

    return (
        <div
            className={classNames('relative overflow-hidden', cardBoxClass(orientation), className)}
            style={style}
            ref={ref}
        >
            <CardFace
                code={code}
                art={art}
                full={full}
                type={type}
                orientation={orientation === 'horizontal' ? 'horizontal' : 'vertical'}
                disableSkeleton={disableSkeleton}
                onLoad={onLoad}
                onError={onError}
                onSlow={onSlow}
            />
        </div>
    );
});
export default CardImage;
