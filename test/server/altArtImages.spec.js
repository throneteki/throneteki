import { readFileSync } from 'fs';
import { mkdtemp, readdir, rm } from 'fs/promises';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import { Jimp } from 'jimp';
import encodeWebp, { init as initWebpEncoder } from '@jsquash/webp/encode.js';
import {
    ImageErrors,
    makeSmallImage,
    prepareArtImage,
    removeArtImages,
    writeArtImages
} from '../../server/altArtImages.js';

const require = createRequire(import.meta.url);

async function makeImage(width, height, mime = 'image/png') {
    return new Jimp({ width, height, color: 0x336699ff }).getBuffer(mime);
}

async function makeWebp(width, height) {
    await initWebpEncoder(
        await WebAssembly.compile(
            readFileSync(require.resolve('@jsquash/webp/codec/enc/webp_enc.wasm'))
        )
    );
    const data = new Uint8ClampedArray(width * height * 4).fill(180);

    return Buffer.from(await encodeWebp({ data, width, height }));
}

const sizeOf = async (buffer) => {
    const image = await Jimp.read(buffer);
    return [image.bitmap.width, image.bitmap.height];
};

describe('alt art images', function () {
    describe('preparing', function () {
        it('should keep a large image at up to three times card size, with a card-size copy', async function () {
            const result = await prepareArtImage(
                await makeImage(950, 1310, 'image/jpeg'),
                'character'
            );

            expect([result.width, result.height]).toEqual([912, 1257]);
            expect(await sizeOf(result.full)).toEqual([912, 1257]);
            expect(await sizeOf(result.small)).toEqual([304, 419]);
            expect(result.full.subarray(1, 4).toString('ascii')).toBe('PNG');
        });

        it('should keep an image between one and three times card size as it is', async function () {
            const result = await prepareArtImage(await makeImage(608, 838), 'agenda');

            expect([result.width, result.height]).toEqual([608, 838]);
            expect(await sizeOf(result.small)).toEqual([304, 419]);
        });

        it('should crop a scan of a printed card to the exact card shape', async function () {
            const result = await prepareArtImage(await makeImage(630, 880), 'character');

            expect([result.width, result.height]).toEqual([630, 868]);
            expect(await sizeOf(result.full)).toEqual([630, 868]);
        });

        it('should make plots landscape', async function () {
            const result = await prepareArtImage(await makeImage(838, 608), 'plot');

            expect([result.width, result.height]).toEqual([838, 608]);
            expect(await sizeOf(result.small)).toEqual([419, 304]);
        });

        it('should read WebP images', async function () {
            const result = await prepareArtImage(await makeWebp(304, 419), 'location');

            expect(await sizeOf(result.full)).toEqual([304, 419]);
        });

        it('should refuse an image more than 3% off the card shape', async function () {
            await expect(prepareArtImage(await makeImage(304, 380), 'character')).rejects.toThrow(
                /shape of this card/
            );
            await expect(prepareArtImage(await makeImage(608, 838), 'plot')).rejects.toThrow(
                /It must be 419 by 304/
            );
        });

        it('should refuse an image smaller than card size', async function () {
            await expect(prepareArtImage(await makeImage(300, 413), 'character')).rejects.toThrow(
                'That image is 300 by 413. It must be at least 304 by 419.'
            );
        });

        it('should refuse files that are not PNG, JPEG or WebP images', async function () {
            await expect(
                prepareArtImage(Buffer.from('GIF89a'.padEnd(64, ' '), 'ascii'), 'character')
            ).rejects.toThrow(ImageErrors.unreadable);
            await expect(prepareArtImage(Buffer.alloc(0), 'character')).rejects.toThrow(
                ImageErrors.missing
            );
        });

        it('should make the card-size copy again from a full image', async function () {
            const { full } = await prepareArtImage(await makeImage(912, 1257), 'character');

            expect(await sizeOf(await makeSmallImage(full, 'character'))).toEqual([304, 419]);
        });
    });

    describe('storing', function () {
        let imageDir;

        beforeEach(async () => {
            imageDir = await mkdtemp(path.join(os.tmpdir(), 'alt-arts-'));
        });

        afterEach(() => rm(imageDir, { recursive: true, force: true }));

        it('should name the full and small files clearly, and delete both', async function () {
            await writeArtImages(
                'abc',
                { full: Buffer.from('f'), small: Buffer.from('s') },
                imageDir
            );
            expect((await readdir(imageDir)).sort()).toEqual(['abc-full.png', 'abc-small.png']);

            await removeArtImages('abc', imageDir);
            expect(await readdir(imageDir)).toEqual([]);
        });
    });
});
