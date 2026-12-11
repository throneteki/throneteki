import plugin from 'tailwindcss/plugin';

const textStroke = { sm: 0.15, md: 0.3, lg: 0.45 };

const rootPx = 16;

const boardSteps = Object.fromEntries(
    Object.entries({
        xs: 0.6,
        sm: 0.8,
        base: 1,
        lg: 1.125,
        xl: 1.25,
        '2xl': 1.563,
        '3xl': 1.953
    }).flatMap(([step, rem]) => [
        [`--step-${step}`, `${rem}rem`],
        [`--lead-${step}`, `${rem}rem`]
    ])
);

// WebKit before iOS 26 does not scale rem lengths inside a zoomed element, only px ones, so the zoomed parts of the board
// give the theme's spacing, radii and text steps in px (the same lengths at the 16px root). Other engines scale both.
const zoomedSteps = Object.fromEntries(
    Object.entries(boardSteps).map(([name, value]) => [name, `${parseFloat(value) * rootPx}px`])
);
const radii = { xs: 0.125, sm: 0.25, md: 0.375, lg: 0.5, xl: 0.75, '2xl': 1, '3xl': 1.5, '4xl': 2 };
const zoomedLengths = {
    ...zoomedSteps,
    '--spacing': `${0.25 * rootPx}px`,
    '--radius': `${0.5 * rootPx}px`,
    ...Object.fromEntries(
        Object.entries(radii).map(([size, rem]) => [`--radius-${size}`, `${rem * rootPx}px`])
    )
};

export default plugin(function ({ addUtilities, matchUtilities }) {
    addUtilities({
        '.hud-zoom': {
            ...zoomedLengths,
            zoom: 'var(--ui-scale, 1)',
            '--font-scale': '1',
            'font-size': `${rootPx}px`,
            // The body's line height at the 16px root (--text-base--line-height), which engines otherwise inherit
            // differently across the zoom
            'line-height': `${1.45 * rootPx}px`
        },
        '.hud-text': {
            ...boardSteps,
            'font-size': 'calc(var(--text-scale, 1) * 1rem)'
        },
        '.card-text': {
            'font-size': 'calc(var(--text-scale, 1) * 0.875rem)',
            'line-height': '1.25'
        },
        '.card-text-sm': {
            'font-size': 'calc(var(--text-scale, 1) * 0.75rem)',
            'line-height': '1.25'
        },
        '.card-text-xs': {
            'font-size': 'calc(var(--text-scale, 1) * 0.625rem)',
            'line-height': '1.25'
        },
        '.card-box': {
            width: 'calc(var(--card-scale, 1) * 4rem)',
            height: 'calc(var(--card-scale, 1) * 5.6rem)',
            'border-radius': 'calc(var(--card-scale, 1) * 0.25rem)'
        },
        '.card-box-horizontal': {
            width: 'calc(var(--card-scale, 1) * 5.6rem)',
            height: 'calc(var(--card-scale, 1) * 4rem)',
            'border-radius': 'calc(var(--card-scale, 1) * 0.25rem)'
        },
        '.card-box-rotated': {
            transform:
                'rotate(90deg) translate(calc(var(--card-scale, 1) * -0.8rem), calc(var(--card-scale, 1) * -0.8rem))'
        },
        '.card-box-kneeled': {
            'margin-bottom': 'calc(var(--card-scale, 1) * 1.6rem)'
        },
        '.card-attachment': {
            'margin-top': 'calc(var(--card-scale, 1) * -5.04rem)'
        },
        '.card-duplicate': {
            'margin-bottom': 'calc(var(--card-scale, 1) * -5.04rem)'
        },
        '.card-duplicate-offset': {
            'margin-top': 'calc(var(--card-scale, 1) * 0.56rem)'
        }
    });
    matchUtilities(
        {
            'text-stroke': (value) => ({
                WebkitTextStroke: `${value}em black`,
                paintOrder: 'stroke fill'
            })
        },
        { values: textStroke }
    );
});
