import { useLayoutEffect } from 'react';
import { isTextEntry } from './useBoardLayout';

export const useAdaptivePage = (active) => {
    useLayoutEffect(() => {
        if (!active) {
            return;
        }

        const meta = document.querySelector('meta[name="viewport"]');
        const viewport = meta?.getAttribute('content');
        // The keyboard covers the page rather than shrinking it, so the board and the stats rail keep their size
        // while something is typed into. The chat, which covers the whole screen, alone follows the keyboard.
        meta?.setAttribute(
            'content',
            `${viewport}, viewport-fit=cover, interactive-widget=resizes-visual`
        );

        const html = document.documentElement;
        // Firefox for Android reports the system navigation bar as a bottom safe area even though the page stops
        // above it, and Edge for iOS the home indicator, which would leave a gap under the board as tall as the bar
        const phantomBottom = /Android.*Firefox\/|EdgiOS\//.test(navigator.userAgent);
        if (phantomBottom) {
            html.style.setProperty('--safe-bottom', '0px');
        }
        // In full screen on Android the page runs under the camera cut-out, and the top safe area is the cut-out's
        // height. Portrait keeps clear of it, the top bar's background filling it; landscape lets the board run
        // under it (page.css)
        const android = /Android/.test(navigator.userAgent);
        if (android) {
            html.dataset.androidBoard = '';
        }
        // What the keyboard leaves of the screen, which the chat fills so its input stays above the keyboard. Measured
        // from the chat's container, as the browser may pan the page, or (iOS) the fixed board with it, to show a field
        // as the keyboard opens. Firefox for Android in full screen never reports the keyboard (Mozilla bug 1886881).
        const visual = window.visualViewport;
        const fit = () => {
            const base =
                document.querySelector('.chat-drawer')?.offsetParent?.getBoundingClientRect().top ??
                0;
            html.style.setProperty('--visual-top', `${Math.max(0, visual.offsetTop - base)}px`);
            html.style.setProperty(
                '--visual-height',
                `${visual.height + Math.min(0, visual.offsetTop - base)}px`
            );
        };
        // The keyboard settles after the focus moves, and not every browser reports each step of it
        let settling = 0;
        const fitWhileSettling = () => {
            cancelAnimationFrame(settling);
            const until = performance.now() + 1000;
            const step = () => {
                fit();
                if (performance.now() < until) {
                    settling = requestAnimationFrame(step);
                }
            };
            step();
        };
        if (visual) {
            visual.addEventListener('resize', fit);
            visual.addEventListener('scroll', fit);
            window.addEventListener('scroll', fit, { passive: true });
            document.addEventListener('focusin', fitWhileSettling);
            document.addEventListener('focusout', fitWhileSettling);
            fit();
        }
        // The page itself never scrolls under the board: a touch-drag on the board would otherwise scroll it, leaving
        // a gap below the board (the board is fixed to the screen, but the page behind it is not)
        const body = document.body;
        const locked = ['overscrollBehavior', 'overflow', 'height'];
        const saved = locked.map((key) => [html.style[key], body.style[key]]);
        for (const el of [html, body]) {
            el.style.overscrollBehavior = 'none';
            el.style.overflow = 'hidden';
            el.style.height = '100%';
        }
        // Except while something is typed into: the browser may scroll to keep the field above the keyboard, and the
        // page goes back once the keyboard closes
        const typing = () => isTextEntry(document.activeElement);
        const stay = () => {
            if (!typing() && (window.scrollX || window.scrollY)) {
                window.scrollTo(0, 0);
            }
        };
        // Where the browser shrinks the page for the keyboard anyway, the board keeps the height it had before it
        // opened while something is typed into, so the keyboard covers its bottom rather than squeezing it
        const holdHeight = (event) => {
            if (isTextEntry(event.target) && !html.style.getPropertyValue('--board-height')) {
                html.style.setProperty('--board-height', `${window.innerHeight}px`);
            }
        };
        const releaseHeight = () => {
            if (!typing()) {
                html.style.removeProperty('--board-height');
            }
        };
        const afterTyping = () =>
            setTimeout(() => {
                releaseHeight();
                stay();
            }, 0);
        stay();
        window.addEventListener('scroll', stay, { passive: true });
        document.addEventListener('focusin', holdHeight);
        document.addEventListener('focusout', afterTyping);

        return () => {
            if (meta && viewport !== null) {
                meta.setAttribute('content', viewport);
            }
            locked.forEach((key, index) => {
                [html.style[key], body.style[key]] = saved[index];
            });
            window.removeEventListener('scroll', stay);
            document.removeEventListener('focusin', holdHeight);
            document.removeEventListener('focusout', afterTyping);
            html.style.removeProperty('--board-height');
            if (visual) {
                visual.removeEventListener('resize', fit);
                visual.removeEventListener('scroll', fit);
                window.removeEventListener('scroll', fit);
                document.removeEventListener('focusin', fitWhileSettling);
                document.removeEventListener('focusout', fitWhileSettling);
                cancelAnimationFrame(settling);
            }
            html.style.removeProperty('--visual-top');
            html.style.removeProperty('--visual-height');
            if (phantomBottom) {
                html.style.removeProperty('--safe-bottom');
            }
            if (android) {
                delete html.dataset.androidBoard;
            }
        };
    }, [active]);
};
