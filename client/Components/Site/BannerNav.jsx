import React, { useLayoutEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import classNames from 'classnames';
import { navigate } from '../../redux/reducers/navigation';

const bannerClass =
    'relative flex min-w-[7.2rem] flex-none items-start justify-center px-3.5 pt-2.25 font-display text-[0.86rem] font-semibold tracking-[0.02em] transition-[height,color] duration-180 ease-smooth [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)] before:absolute before:inset-x-0 before:top-0 before:h-0.75 focus-visible:outline-none motion-reduce:transition-none';
const currentClass =
    'h-16.5 bg-[linear-gradient(180deg,var(--banner-current),var(--color-banner-deep))] text-ink before:bg-gold';
const idleClass =
    'h-12.5 bg-banner-idle text-ink-dim before:bg-gold-line hover:h-14 hover:text-ink focus-visible:bg-[color-mix(in_srgb,var(--color-banner-idle),var(--color-ink)_10%)] focus-visible:text-ink';

const BannerNav = ({ label, items, current }) => {
    const dispatch = useDispatch();
    const listRef = useRef();

    useLayoutEffect(() => {
        const list = listRef.current;
        const active = list?.querySelector('[aria-current="page"]');
        if (active && list.scrollWidth > list.clientWidth) {
            list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
        }
    }, [current]);

    const onClick = (event, path) => {
        if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        event.preventDefault();
        dispatch(navigate(path));
    };

    return (
        <>
            <div className='relative z-2 mx-3.5 h-1 rounded-xs bg-[linear-gradient(180deg,#8a7040,#4a3b1f)]' />
            <nav
                aria-label={label}
                className='relative z-1 -mb-4.5 -mt-1 flex gap-1.5 overflow-x-auto px-6.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                ref={listRef}
            >
                {items.map((item) => (
                    <a
                        key={item.key}
                        href={item.path}
                        aria-current={item.key === current ? 'page' : undefined}
                        className={classNames(
                            bannerClass,
                            item.key === current ? currentClass : idleClass
                        )}
                        onClick={(event) => onClick(event, item.path)}
                    >
                        {item.label}
                        {item.mark && (
                            <span
                                title={item.mark}
                                className='ml-2 mt-1.75 h-1.5 w-1.5 flex-none rotate-45 bg-gold'
                            />
                        )}
                    </a>
                ))}
            </nav>
        </>
    );
};

export default BannerNav;
