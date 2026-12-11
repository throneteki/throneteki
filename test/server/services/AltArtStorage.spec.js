import { mkdtemp, readdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { Jimp } from 'jimp';
import AltArtStorageService from '../../../server/services/AltArtStorageService.js';

vi.mock('../../../server/log.js', () => ({
    default: { warn: vi.fn(), error: vi.fn(), info: vi.fn() }
}));

const s3Settings = {
    endpoint: 'https://syd1.digitaloceanspaces.com',
    region: 'syd1',
    bucket: 'tit',
    accessKeyId: 'key',
    secretAccessKey: 'secret'
};

const config = (s3) => ({ getValue: (key) => (key === 'altArts' ? { s3 } : undefined) });

describe('alt art storage', function () {
    let imageDir;
    let full;
    let sent;

    const storageWith = (s3, failing) => {
        const storage = new AltArtStorageService(config(s3), { imageDir });
        if (storage.client) {
            storage.client = {
                send: vi.fn(async (command) => {
                    sent.push(command);
                    if (failing?.(command)) {
                        throw new Error('Access denied');
                    }

                    return { Body: { transformToByteArray: async () => new Uint8Array(full) } };
                })
            };
        }

        return storage;
    };

    const files = async () => (await readdir(imageDir)).sort();
    const commandsOf = (name) => sent.filter((command) => command.constructor.name === name);

    beforeAll(async () => {
        full = await new Jimp({ width: 608, height: 838, color: 0x336699ff }).getBuffer(
            'image/png'
        );
    });

    beforeEach(async () => {
        imageDir = await mkdtemp(path.join(os.tmpdir(), 'alt-art-storage-'));
        sent = [];
    });

    afterEach(() => rm(imageDir, { recursive: true, force: true }));

    it('should give the link to the full image in the alts folder, or none without settings', function () {
        expect(storageWith(s3Settings).imageUrl('abc')).toBe(
            'https://tit.syd1.digitaloceanspaces.com/alts/abc-full.png'
        );
        expect(storageWith({ ...s3Settings, bucket: '' }).imageUrl('abc')).toBeNull();
    });

    it('should keep both files here and the full image in the bucket, readable by link', async function () {
        await storageWith(s3Settings).save('abc', { full, small: Buffer.from('small') });

        expect(await files()).toEqual(['abc-full.png', 'abc-small.png']);
        const [put] = commandsOf('PutObjectCommand');
        expect(put.input).toEqual(
            expect.objectContaining({
                Bucket: 'tit',
                Key: 'alts/abc-full.png',
                ContentType: 'image/png',
                ACL: 'public-read'
            })
        );
    });

    it('should keep images here only without settings', async function () {
        const storage = storageWith(undefined);
        await storage.save('abc', { full, small: Buffer.from('small') });

        expect(storage.isEnabled).toBe(false);
        expect(await files()).toEqual(['abc-full.png', 'abc-small.png']);
    });

    it('should store neither copy when the bucket refuses the image', async function () {
        const storage = storageWith(s3Settings, (command) => command.input.Body);

        await expect(storage.save('abc', { full, small: Buffer.from('small') })).rejects.toThrow(
            /could not be uploaded/
        );
        expect(await files()).toEqual([]);
        expect(commandsOf('DeleteObjectCommand')).toHaveLength(1);
    });

    it('should take the image out of the bucket when it cannot be kept here', async function () {
        const blocked = path.join(imageDir, 'blocked');
        await writeFile(blocked, 'not a folder');
        const storage = new AltArtStorageService(config(s3Settings), { imageDir: blocked });
        storage.client = { send: vi.fn(async (command) => sent.push(command)) };

        await expect(storage.save('abc', { full, small: Buffer.from('small') })).rejects.toThrow(
            /could not be uploaded/
        );
        expect(commandsOf('DeleteObjectCommand')[0].input.Key).toBe('alts/abc-full.png');
    });

    it('should delete the files here even when the bucket fails', async function () {
        const storage = storageWith(s3Settings, (command) => !command.input.Body);
        await storage.save('abc', { full, small: Buffer.from('small') });

        await storage.delete('abc');

        expect(await files()).toEqual([]);
    });

    it('should restore a missing art from the bucket, making the small image again', async function () {
        const storage = storageWith(s3Settings);

        await expect(storage.restore({ publicId: 'abc', cardType: 'character' })).resolves.toBe(
            true
        );
        expect(await files()).toEqual(['abc-full.png', 'abc-small.png']);
        const small = await Jimp.read(path.join(imageDir, 'abc-small.png'));
        expect([small.bitmap.width, small.bitmap.height]).toEqual([304, 419]);

        await expect(storage.restore({ publicId: 'abc', cardType: 'character' })).resolves.toBe(
            false
        );
        expect(commandsOf('GetObjectCommand')).toHaveLength(1);
    });

    it('should make a missing small image from the full one here, without the bucket', async function () {
        await writeFile(path.join(imageDir, 'abc-full.png'), full);
        const storage = storageWith(undefined);

        await expect(storage.restore({ publicId: 'abc', cardType: 'character' })).resolves.toBe(
            true
        );
        expect(await files()).toEqual(['abc-full.png', 'abc-small.png']);
        await expect(storage.restore({ publicId: 'xyz', cardType: 'character' })).rejects.toThrow(
            'S3 storage is not configured'
        );
    });
});
