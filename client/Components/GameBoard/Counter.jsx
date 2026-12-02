import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import ThronesIcon from './ThronesIcon';
import { motionOff } from '../../flip';
import { firstSight, hold, release, remember } from '../../counterMemory';

const countUpStep = 130;

const pop = (el) =>
    el.animate([{ scale: 1 }, { scale: 1.35, offset: 0.35 }, { scale: 1 }], {
        duration: 300,
        easing: 'ease-out'
    });

const deltaClass =
    'pointer-events-none absolute bottom-[60%] left-1/2 z-10 whitespace-nowrap rounded-full border border-black/60 px-[0.4em] py-[0.05em] text-[max(0.85rem,1.5em)] font-extrabold leading-[1.2] shadow-[0_2px_6px_rgba(0,0,0,0.8)] text-shadow-[0_1px_2px_rgba(0,0,0,0.9)]';
const cancelClass =
    'before:absolute before:left-0.75 before:top-0.75 before:h-0.5 before:w-full before:origin-top-left before:rotate-45 before:bg-[red]';

// Cards that turn or fly are their own stacking contexts, so a change shown inside the counter
// would go under the cards drawn after it.
const deltaHost = (el) => {
    const layer = document.querySelector('[data-flight-layer]');
    if (!layer?.parentElement?.contains(el)) {
        return el;
    }
    const counter = el.getBoundingClientRect();
    const origin = layer.getBoundingClientRect();
    const anchor = document.createElement('div');
    anchor.className = 'pointer-events-none absolute';
    Object.assign(anchor.style, {
        left: `${counter.left - origin.left}px`,
        top: `${counter.top - origin.top}px`,
        width: `${counter.width}px`,
        height: `${counter.height}px`,
        fontSize: getComputedStyle(el).fontSize
    });
    layer.append(anchor);
    return anchor;
};

const floatChange = (el, change) => {
    const { backgroundColor, color } = getComputedStyle(el);
    const host = deltaHost(el);
    const delta = document.createElement('span');
    delta.textContent = change > 0 ? `+${change}` : `${change}`;
    delta.className = deltaClass;
    Object.assign(delta.style, {
        color,
        backgroundColor: 'black',
        backgroundImage: `linear-gradient(${backgroundColor}, ${backgroundColor})`
    });
    host.append(delta);
    const float = delta.animate(
        [
            { opacity: 0, translate: '-50% 10%', scale: 0.6 },
            { opacity: 1, translate: '-50% -70%', scale: 1.2, offset: 0.18 },
            { opacity: 1, translate: '-50% -95%', scale: 1, offset: 0.7 },
            { opacity: 0, translate: '-50% -150%', scale: 1 }
        ],
        { duration: 1400, easing: 'ease-out' }
    );
    float.onfinish = float.oncancel = () => (host === el ? delta : host).remove();
};

const useCounterMotion = (id, value, countsUp) => {
    const ref = useRef(null);
    const [start] = useState(() => firstSight(id, value, countsUp));
    const [shown, setShown] = useState(() => (motionOff() ? value : start.shown));
    const previous = useRef(start.previous);
    const placing = useRef(!!start.placed);

    useEffect(() => {
        hold(id);
        return () => release(id);
    }, [id]);

    useLayoutEffect(() => {
        const before = previous.current;
        const placed = placing.current;
        placing.current = false;
        previous.current = value;
        remember(id, value);
        const el = ref.current;

        if (!el || motionOff()) {
            setShown(value);
            return;
        }

        if (placed) {
            pop(el);
            if (typeof value !== 'number' || start.shown >= value) {
                return;
            }
            let count = start.shown;
            const timer = setInterval(() => {
                count += 1;
                setShown(count);
                pop(el);
                if (count >= value) {
                    clearInterval(timer);
                }
            }, countUpStep);
            return () => clearInterval(timer);
        }

        setShown(value);
        if (before === value) {
            return;
        }
        pop(el);
        const change = Number(value) - Number(before);
        if (typeof value === 'number' && Number.isFinite(change) && change !== 0) {
            floatChange(el, change);
        }
    }, [id, value, start]);

    return { ref, shown };
};

const counterColours = (name) => ({
    'bg-green-900/85': name === 'dupe',
    'bg-red-800/85': name === 'strength' || name === 'blood',
    'bg-blue-900/85': name === 'card-power',
    'bg-gray-500/85': name === 'stand',
    'bg-yellow-900/85': name === 'poison',
    'bg-yellow-400/85': name === 'gold',
    'bg-gray-300/85': name === 'valarmorghulis',
    'bg-orange-800/85': name === 'betrayal' || name === 'journey',
    'bg-purple-800/85': name === 'vengeance' || name === 'shadow',
    'bg-lime-400/85': name === 'ear',
    'bg-purple-600/85': name === 'kiss',
    'bg-yellow-700/85': name === 'bell',
    'bg-white/85 text-black': name === 'prayer' || name === 'ghost',
    'bg-gray-400/85': name === 'tale',
    'bg-teal-600/85': name === 'venom',
    'bg-panel/90': name === 'challenge-icon' || name === 'faction'
});

const Counter = ({ id, name, cancel, fade, icon, shortName, value, className, countsUp }) => {
    const { ref, shown } = useCounterMotion(id, icon ? cancel : value, countsUp);
    const getClassName = useCallback(() => {
        return classNames(
            'relative p-0 card-text w-(--counter-size) h-(--counter-size) flex justify-center items-center rounded-md',
            `${name}-token`,
            counterColours(name),
            {
                [cancelClass]: cancel,
                'fade-out': fade
            },
            className
        );
    }, [name, cancel, fade, className]);

    const counterClassName = getClassName();

    if (icon) {
        return (
            <div ref={ref} className={counterClassName}>
                <ThronesIcon icon={icon} noSize />
            </div>
        );
    }

    return (
        <div ref={ref} key={name} className={counterClassName}>
            {shortName}
            {shown}
        </div>
    );
};

export default Counter;
