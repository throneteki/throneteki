import React from 'react';
import { cardBoxClass } from '../../cardScale';

const maxLayers = 6;
const steps = [1, 4, 10, 20, 30, 40];
const stepRem = 0.075;

const depthLayers = (count) => steps.filter((step) => count >= step).length;

export const pileRise = (count) =>
    `calc(var(--card-scale, 1) * ${depthLayers(count) * stepRem}rem)`;

export const raisedStyle = {
    translate: '0 calc(-1 * var(--pile-rise, 0px))',
    transitionProperty: 'translate'
};

// The cards on top of a deep pile. Moving them up makes them a layer of their own, which is put at the level
// cards lie at, so the board's zone stays under them where the pile stands up into it.
export const raisedStackStyle = { ...raisedStyle, zIndex: 200 };

const PileDepth = ({ count, orientation }) => {
    const layers = depthLayers(count);

    return (
        <>
            {Array.from({ length: maxLayers }, (_, height) => (
                <div
                    key={height}
                    className={`${cardBoxClass(orientation)} shift-smooth pointer-events-none absolute left-0 top-0 rounded-[calc(var(--card-scale,1)*0.25rem)] border-b border-black/60`}
                    style={{
                        opacity: height < layers ? 1 : 0,
                        translate: `0 calc(var(--card-scale, 1) * ${-height * stepRem}rem)`,
                        background: height % 2 ? '#5d5d5d' : '#4b4b4b',
                        transitionProperty: 'opacity'
                    }}
                />
            ))}
        </>
    );
};

export default PileDepth;
