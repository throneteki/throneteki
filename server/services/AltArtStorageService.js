import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import {
    DeleteObjectCommand,
    GetObjectCommand,
    PutObjectCommand,
    S3Client
} from '@aws-sdk/client-s3';
import {
    AltArtFolder,
    AltArtImageDir,
    AltArtImageError,
    fullImageName,
    makeSmallImage,
    removeArtImages,
    smallImageName,
    writeArtImages
} from '../altArtImages.js';
import logger from '../log.js';
import { ImageMessages } from '../../shared/altArts.js';

const readSettings = (configService) => {
    const s3 = configService.getValue('altArts')?.s3 ?? {};

    return ['endpoint', 'region', 'bucket', 'accessKeyId', 'secretAccessKey'].every(
        (key) => typeof s3[key] === 'string' && s3[key].trim()
    )
        ? s3
        : undefined;
};

// Keeps each alt art's images in two places: both files on this server, where the site serves
// them, and the full one in an S3-compatible bucket (DigitalOcean Spaces), the copy that outlives
// any one server or volume. Without S3 settings, images are kept on this server only.
class AltArtStorageService {
    constructor(configService, { imageDir = AltArtImageDir } = {}) {
        this.imageDir = imageDir;
        this.settings = readSettings(configService);
        if (this.settings) {
            this.client = new S3Client({
                endpoint: this.settings.endpoint,
                region: this.settings.region,
                credentials: {
                    accessKeyId: this.settings.accessKeyId,
                    secretAccessKey: this.settings.secretAccessKey
                }
            });
        }
    }

    get isEnabled() {
        return !!this.client;
    }

    key(publicId) {
        return `${AltArtFolder}/${fullImageName(publicId)}`;
    }

    imageUrl(publicId) {
        if (!this.isEnabled) {
            return null;
        }

        const url = new URL(this.settings.endpoint);
        url.hostname = `${this.settings.bucket}.${url.hostname}`;
        url.pathname = `/${this.key(publicId)}`;

        return url.href;
    }

    // Both copies are stored, or neither
    async save(publicId, { full, small }) {
        const results = await Promise.allSettled([
            this.isEnabled &&
                this.client.send(
                    new PutObjectCommand({
                        Bucket: this.settings.bucket,
                        Key: this.key(publicId),
                        Body: full,
                        ContentType: 'image/png',
                        CacheControl: 'public, max-age=31536000, immutable',
                        ACL: 'public-read'
                    })
                ),
            writeArtImages(publicId, { full, small }, this.imageDir)
        ]);

        const failure = results.find((result) => result.status === 'rejected');
        if (failure) {
            logger.error('Could not store alt-art image %s: %s', publicId, failure.reason);
            await this.delete(publicId);
            throw new AltArtImageError(ImageMessages.uploadFailed);
        }
    }

    // Deleting goes ahead in each place even if the other fails; a failure is only logged
    async delete(publicId) {
        const results = await Promise.allSettled([
            this.isEnabled &&
                this.client.send(
                    new DeleteObjectCommand({
                        Bucket: this.settings.bucket,
                        Key: this.key(publicId)
                    })
                ),
            removeArtImages(publicId, this.imageDir)
        ]);

        for (const result of results.filter((result) => result.status === 'rejected')) {
            logger.error('Could not delete alt-art image %s: %s', publicId, result.reason);
        }
    }

    // Brings back an art's missing files: the full image from the bucket, and the small one made
    // from it. Resolves true if anything was missing.
    async restore({ publicId, cardType }) {
        const fullPath = path.join(this.imageDir, fullImageName(publicId));
        const hasFull = existsSync(fullPath);
        if (hasFull && existsSync(path.join(this.imageDir, smallImageName(publicId)))) {
            return false;
        }

        if (!hasFull && !this.isEnabled) {
            throw new Error('S3 storage is not configured');
        }

        const full = hasFull ? await readFile(fullPath) : await this.download(publicId);
        await writeArtImages(
            publicId,
            { full: hasFull ? undefined : full, small: await makeSmallImage(full, cardType) },
            this.imageDir
        );

        return true;
    }

    async download(publicId) {
        const response = await this.client.send(
            new GetObjectCommand({ Bucket: this.settings.bucket, Key: this.key(publicId) })
        );
        const bytes = await response.Body.transformToByteArray();

        return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
}

export default AltArtStorageService;
