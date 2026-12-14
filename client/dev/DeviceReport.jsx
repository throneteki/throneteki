import React, { useState } from 'react';
import { createPortal } from 'react-dom';

const round = (value) => Math.round(value * 100) / 100;

const zoomTaken = (zoom) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:fixed;left:0;top:0;width:100px;height:10px;visibility:hidden;--probe:0.5;zoom:${zoom}`;
    document.body.append(probe);
    const taken = round(probe.getBoundingClientRect().width / 100);
    const computed = getComputedStyle(probe).zoom;
    probe.remove();
    return `${taken} (computed ${computed})`;
};

// Both boxes are 100px at the 16px root; an engine that leaves rem alone under zoom draws the rem one larger
const remUnderZoom = () => {
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;zoom:0.5';
    holder.innerHTML =
        '<div style="width:100px;height:1px"></div><div style="width:6.25rem;height:1px"></div>';
    document.body.append(holder);
    const [px, rem] = [...holder.children].map((child) => child.offsetWidth);
    holder.remove();
    return px === rem ? `scaled (both ${px})` : `NOT scaled (px ${px}, rem ${rem})`;
};

const safeAreas = () => {
    const probe = document.createElement('div');
    probe.style.cssText =
        'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => style[`padding${side}`]);
    probe.remove();
    const used = getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom');
    return `${sides.join(' ')} (--safe-bottom ${used || 'unset'})`;
};

const overflowOf = (selector) => {
    const element = document.querySelector(selector);
    return element
        ? `${element.scrollWidth} in ${element.clientWidth}, tools ${[
              ...element.querySelectorAll('[data-tool-group] > *')
          ]
              .map((child) => child.offsetWidth)
              .join('+')}`
        : 'none';
};

const measure = () => {
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const box = (selector) => {
        const element = typeof selector === 'string' ? document.querySelector(selector) : selector;
        if (!element) {
            return 'none';
        }
        const rect = element.getBoundingClientRect();
        return `${round(rect.left)},${round(rect.top)} ${round(rect.width)}x${round(rect.height)} (layout ${element.offsetWidth}x${element.offsetHeight}, zoom ${getComputedStyle(element).zoom})`;
    };
    const visual = window.visualViewport;
    return [
        ['Browser', navigator.userAgent],
        ['Touch points', navigator.maxTouchPoints],
        ['Pixel ratio', window.devicePixelRatio],
        [
            'Window',
            `${window.innerWidth}x${window.innerHeight} (outer ${window.outerWidth}x${window.outerHeight})`
        ],
        ['Screen', `${screen.width}x${screen.height}`],
        [
            'Visual viewport',
            visual
                ? `${round(visual.width)}x${round(visual.height)} scale ${round(visual.scale)} at ${round(visual.offsetLeft)},${round(visual.offsetTop)}`
                : 'none'
        ],
        [
            'Page',
            `${root.clientWidth}x${root.clientHeight}, scrolls ${root.scrollWidth}x${root.scrollHeight}`
        ],
        ['Root font size', styles.fontSize],
        ['Text size adjust', styles.webkitTextSizeAdjust || styles.textSizeAdjust || 'none'],
        ['Board layout', root.dataset.boardLayout],
        ['--ui-scale', styles.getPropertyValue('--ui-scale') || 'unset'],
        ['--card-scale', styles.getPropertyValue('--card-scale') || 'unset'],
        ['zoom: 0.5', zoomTaken('0.5')],
        ['zoom: var()', zoomTaken('var(--probe)')],
        ['zoom: calc()', zoomTaken('calc(0.25 * 2)')],
        ['Supports zoom var()', CSS.supports('zoom', 'var(--probe)')],
        ['rem under zoom', remUnderZoom()],
        ['Board area', box('[data-layout]')],
        ['Chat drawer', box('.chat-drawer')],
        ['Chat contents', box('.chat-drawer .hud-zoom')],
        ['First zoomed bar', box('.hud-zoom')],
        [
            'Seat bars',
            [...document.querySelectorAll('[data-seat-bar]')].map(box).join(' | ') || 'none'
        ],
        ['Prompt', box('[data-prompt-bar]')],
        ['Safe areas', safeAreas()],
        ['Bottom bar', box('[data-region="tools"] [data-stats-bar]')],
        ['Bottom bar fit', overflowOf('[data-region="tools"] [data-stats-bar]')]
    ];
};

const DeviceReport = () => {
    const [report, setReport] = useState(null);
    const text = report?.map(([name, value]) => `${name}: ${value}`).join('\n');

    return (
        <>
            <button
                type='button'
                className='rounded-md bg-white/10 px-2 py-1 text-left hover:bg-white/20'
                onClick={() => setReport(measure())}
            >
                Device report
            </button>
            {report &&
                createPortal(
                    <div className='fixed inset-x-2 top-2 z-500 max-h-[90dvh] overflow-auto rounded-lg border border-white/15 bg-black/95 p-3 text-xs text-white'>
                        <pre className='whitespace-pre-wrap break-all'>{text}</pre>
                        <div className='mt-2 flex gap-2'>
                            <button
                                type='button'
                                className='rounded-md bg-white/10 px-2 py-1'
                                onClick={() => navigator.clipboard?.writeText(text)}
                            >
                                Copy
                            </button>
                            <button
                                type='button'
                                className='rounded-md bg-white/10 px-2 py-1'
                                onClick={() => setReport(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>,
                    document.body
                )}
        </>
    );
};

export default DeviceReport;
