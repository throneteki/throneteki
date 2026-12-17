export const AltArtImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const MaxAltArtBytes = 15 * 1024 * 1024;
export const MaxAltArtPixels = 6000;
export const MaxMessageLength = 500;
export const MaxNoteLength = 200;
export const MaxRecipientsPerSend = 1000;
// Scans of a printed card (63 by 88 mm) are about 1.3% narrower than card images, so the shape
// warning allows a little more than that
const ShapeTolerance = 0.03;

export const isLandscape = (cardType) => cardType === 'plot';

export const artSize = (cardType) =>
    isLandscape(cardType) ? { width: 419, height: 304 } : { width: 304, height: 419 };

export const ImageMessages = {
    required: 'Image is required.',
    unsupported: 'Image type is not supported. Use a PNG, JPEG or WebP file.',
    unreadable: 'Image could not be read. Use a PNG, JPEG or WebP file.',
    fileTooLarge: 'Image file is too large. The limit is 15 MB.',
    tooManyPixels: 'Image is too large. The limit is 6,000 pixels on each side.',
    wrongOrientation: 'Image does not match the orientation of this card. Upload a new image.',
    uploadFailed: 'Image could not be uploaded. Try again later.'
};

export function artImageError({ type, width, height }) {
    if (!AltArtImageTypes.includes(type)) {
        return ImageMessages.unsupported;
    }

    if (width > MaxAltArtPixels || height > MaxAltArtPixels) {
        return ImageMessages.tooManyPixels;
    }

    return undefined;
}

export function artImageWarnings({ width, height }, cardType) {
    const size = artSize(cardType);
    const warnings = [];

    if (Math.abs(width / height / (size.width / size.height) - 1) > ShapeTolerance) {
        warnings.push(`Image is not card-shaped (${width} × ${height}) and will be stretched.`);
    }

    if (width < size.width || height < size.height) {
        warnings.push(`Image is below ${size.width} × ${size.height} and will be enlarged.`);
    }

    return warnings;
}

export function readText(value, maxLength) {
    if (value === undefined || value === null) {
        return '';
    }

    return typeof value === 'string' && value.trim().length <= maxLength ? value.trim() : undefined;
}

export function readExpiry(value, now = new Date()) {
    if (value === undefined || value === null || value === '') {
        return { expiresAt: null };
    }

    const date = typeof value === 'string' ? new Date(value) : undefined;
    if (!date || isNaN(date)) {
        return { error: 'The expiry is not a valid date' };
    }

    if (date <= now) {
        return { error: 'The expiry must be in the future' };
    }

    return { expiresAt: date };
}

export function readSendOptions(body = {}) {
    const { expiresAt, error } = readExpiry(body.expiresAt);
    if (error) {
        return { error };
    }

    const note = readText(body.note, MaxNoteLength);
    if (note === undefined) {
        return { error: `The admin note can be at most ${MaxNoteLength} characters` };
    }

    const message = readText(body.message, MaxMessageLength);
    if (message === undefined) {
        return { error: `The message can be at most ${MaxMessageLength} characters` };
    }

    return { options: { expiresAt, note: note || null, message: message || null } };
}
