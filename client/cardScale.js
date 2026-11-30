const autoStep = 0.05;

export const settleAutoCardScale = (current, next) => {
    if (current === null || current === undefined || next < current) {
        return next;
    }

    return next - current >= autoStep * 2 - 1e-9 ? next : current;
};

export const cardBoxClass = (orientation = 'vertical') => {
    switch (orientation) {
        case 'horizontal':
            return 'card-box-horizontal';
        case 'kneeled':
            return 'card-box-horizontal card-box-kneeled';
        case 'rotated':
            return 'card-box card-box-rotated';
        default:
            return 'card-box';
    }
};

export const cardScaleOf = (el) => {
    const value = el && parseFloat(getComputedStyle(el).getPropertyValue('--card-scale'));
    return Number.isFinite(value) && value > 0 ? value : undefined;
};

export const remSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

export const safeAreaHeight = () => {
    const style = getComputedStyle(document.documentElement);
    return ['--safe-top', '--safe-bottom'].reduce(
        (sum, name) => sum + (parseFloat(style.getPropertyValue(name)) || 0),
        0
    );
};

export const cardWidth = 'calc(var(--card-scale, 1) * 4rem)';
export const cardHeight = 'calc(var(--card-scale, 1) * 5.6rem)';

const imageSizes = {
    sm: 0.6,
    md: 1,
    lg: 1.4,
    xl: 2,
    '2xl': 3,
    '3xl': 4,
    '4xl': 5,
    small: 0.6,
    normal: 1,
    large: 1.4,
    'x-large': 2,
    '2x-large': 3,
    '3x-large': 4,
    '4x-large': 5
};

export const resolveImageScale = (size) => imageSizes[size] ?? 1;
