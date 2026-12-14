import plugin from 'tailwindcss/plugin';

const textStroke = { sm: 0.15, md: 0.3, lg: 0.45 };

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

const rootPx = (rem) => `calc(var(--root-px) * ${rem})`;

// WebKit before iOS 26 scales px lengths inside a zoomed element but not rem ones, so the zoomed parts of the board
// take the theme's lengths from --root-px, the root font size as a px length.
const zoomedSteps = Object.fromEntries(
    Object.entries(boardSteps).map(([name, value]) => [name, rootPx(parseFloat(value))])
);
const radii = { xs: 0.125, sm: 0.25, md: 0.375, lg: 0.5, xl: 0.75, '2xl': 1, '3xl': 1.5, '4xl': 2 };
const zoomedLengths = {
    ...zoomedSteps,
    '--spacing': rootPx(0.25),
    '--radius': rootPx(0.5),
    ...Object.fromEntries(
        Object.entries(radii).map(([size, rem]) => [`--radius-${size}`, rootPx(rem)])
    )
};

export default plugin(function ({ addBase, addUtilities, matchUtilities }) {
    addBase({
        '@property --root-px': { syntax: "'<length>'", inherits: 'true', 'initial-value': '16px' },
        // 1em, as WebKit resolves 1rem here against the initial 16px rather than the root's own size
        html: { '--root-px': '1em' }
    });
    addUtilities({
        '.hud-zoom': {
            ...zoomedLengths,
            zoom: 'var(--ui-scale, 1)',
            '--font-scale': '1',
            'font-size': rootPx(1),
            // The body's line height (--text-base--line-height), which engines otherwise inherit differently across the zoom
            'line-height': rootPx(1.45)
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
