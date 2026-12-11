import crypto from 'crypto';
import { readFileSync } from 'fs';
import { mkdir, rm } from 'fs/promises';
import { createRequire } from 'module';
import path from 'path';
import decodeWebp, { init as initWebp } from '@jsquash/webp/decode.js';
import { Jimp, ResizeStrategy } from 'jimp';
import { readImageInfo } from './imageInfo.js';
import { writeAtomically } from './util.js';
import { MaxAltArtBytes, artImageProblem, artSize } from '../shared/altArts.js';

export const AltArtFolder = 'alts';
export const AltArtImageDir = path.join(
    import.meta.dirname,
    '..',
    'public',
    'img',
    'cards',
    AltArtFolder
);

// Alt arts can have smaller text than the originals, so up to three times card size is kept for
// the zoomed card
const MaxScale = 3;

export class AltArtImageError extends Error {
    constructor(message) {
        super(message);
        this.expose = true;
    }
}

export const ImageErrors = {
    missing: 'Choose an image',
    unreadable: 'That isn’t an image we can read. Use a PNG, JPEG or WebP.',
    tooLarge: 'That image is too large. The limit is 15 MB.'
};

export const fullImageName = (publicId) => `${publicId}-full.png`;
export const smallImageName = (publicId) => `${publicId}-small.png`;

const require = createRequire(import.meta.url);
let webpDecoder;

// The decoder would otherwise fetch its WebAssembly by URL, which Node can't do for a file
const loadWebpDecoder = () => {
    webpDecoder ??= WebAssembly.compile(
        readFileSync(require.resolve('@jsquash/webp/codec/dec/webp_dec.wasm'))
    ).then((module) => initWebp(module));

    return webpDecoder;
};

async function decodeImage(buffer, type) {
    try {
        if (type === 'image/webp') {
            await loadWebpDecoder();
            const { data, width, height } = await decodeWebp(new Uint8Array(buffer).buffer);

            return new Jimp({ data: Buffer.from(data.buffer), width, height });
        }

        return await Jimp.read(buffer);
    } catch {
        throw new AltArtImageError(ImageErrors.unreadable);
    }
}

// Re-encoding to fresh PNGs drops anything else the file carried. The full image is cropped from
// the centre to the card's exact shape; the small one is card size, for the board and lists.
export async function prepareArtImage(buffer, cardType) {
    if (!buffer?.length) {
        throw new AltArtImageError(ImageErrors.missing);
    }

    if (buffer.length > MaxAltArtBytes) {
        throw new AltArtImageError(ImageErrors.tooLarge);
    }

    const info = readImageInfo(buffer);
    const problem = info ? artImageProblem(info, cardType) : ImageErrors.unreadable;
    if (problem) {
        throw new AltArtImageError(problem);
    }

    const image = await decodeImage(buffer, info.type);
    const size = artSize(cardType);
    const scale = Math.min(MaxScale, info.width / size.width, info.height / size.height);
    const width = Math.round(size.width * scale);
    const height = Math.round(size.height * scale);

    image.cover({ w: width, h: height, mode: ResizeStrategy.HERMITE });
    const full = await image.getBuffer('image/png');
    image.resize({ w: size.width, h: size.height, mode: ResizeStrategy.HERMITE });
    const small = await image.getBuffer('image/png');

    return { full, small, width, height };
}

export async function makeSmallImage(full, cardType) {
    const image = await decodeImage(full, 'image/png');
    const size = artSize(cardType);
    image.cover({ w: size.width, h: size.height, mode: ResizeStrategy.HERMITE });

    return image.getBuffer('image/png');
}

export function newPublicId() {
    return crypto.randomBytes(16).toString('base64url');
}

export async function writeArtImages(publicId, { full, small }, imageDir = AltArtImageDir) {
    await mkdir(imageDir, { recursive: true });
    await Promise.all([
        full && writeAtomically(path.join(imageDir, fullImageName(publicId)), full),
        small && writeAtomically(path.join(imageDir, smallImageName(publicId)), small)
    ]);
}

export async function removeArtImages(publicId, imageDir = AltArtImageDir) {
    await Promise.all(
        [fullImageName(publicId), smallImageName(publicId)].map((name) =>
            rm(path.join(imageDir, name), { force: true })
        )
    );
}
