export const AltArtImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const MaxAltArtBytes = 15 * 1024 * 1024;
export const MaxAltArtPixels = 6000;
// Scans of a printed card (63 by 88 mm) are about 1.3% narrower than card images, so the shape
// check has to allow a little more than that
const ShapeTolerance = 0.03;

export const isLandscape = (cardType) => cardType === 'plot';

export const artSize = (cardType) =>
    isLandscape(cardType) ? { width: 419, height: 304 } : { width: 304, height: 419 };

// Why an image of this type and size can't be the card's alt art, or undefined when it can
export function artImageProblem({ type, width, height }, cardType) {
    if (!AltArtImageTypes.includes(type)) {
        return 'That isn’t an image we can read. Use a PNG, JPEG or WebP.';
    }

    if (width > MaxAltArtPixels || height > MaxAltArtPixels) {
        return 'That image is too large. The limit is 6,000 pixels a side.';
    }

    const size = artSize(cardType);
    if (Math.abs(width / height / (size.width / size.height) - 1) > ShapeTolerance) {
        return `That image is ${width} by ${height}, which isn’t the shape of this card. It must be ${size.width} by ${size.height}, or the same shape larger.`;
    }

    if (width < size.width || height < size.height) {
        return `That image is ${width} by ${height}. It must be at least ${size.width} by ${size.height}.`;
    }

    return undefined;
}
