import crypto from 'crypto';
import dns from 'dns';
import { mkdir, writeFile } from 'fs/promises';
import http from 'http';
import https from 'https';
import net from 'net';
import path from 'path';
import { Jimp } from 'jimp';
import { readImageInfo } from './imageInfo.js';

export const PortraitSize = { width: 304, height: 419 };
export const LandscapeSize = { width: 419, height: 304 };
export const MaxImageBytes = 5 * 1024 * 1024;
const MaxSourcePixels = 6000;
const TimeoutMs = 10000;
const MaxRedirects = 3;
const ReadableTypes = ['image/png', 'image/jpeg'];

export class AltArtImageError extends Error {
    constructor(message) {
        super(message);
        this.expose = true;
    }
}

export const ImageErrors = {
    badUrl: 'That isn’t a web address',
    notFound: 'No image at that address',
    unreachable: 'Couldn’t reach that address',
    unreadable: 'That isn’t an image we can read. Use a PNG or JPEG',
    tooLarge: 'That image is too large'
};

// BlockList counts every IPv4 address as inside the IPv4-mapped range, so mapped addresses are
// checked on their own list, and only for IPv6
const mapped = new net.BlockList();
mapped.addSubnet('::ffff:0:0', 96, 'ipv6');

const blocked = new net.BlockList();
for (const [address, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4]
]) {
    blocked.addSubnet(address, prefix, 'ipv4');
}

for (const [address, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['64:ff9b::', 96],
    ['fc00::', 7],
    ['fe80::', 10],
    ['ff00::', 8]
]) {
    blocked.addSubnet(address, prefix, 'ipv6');
}

// An admin enters these URLs, but the server fetches them, so they must not reach the services
// inside our own network. The check runs on the address actually connected to, which also covers
// redirects and hostnames that resolve to a private address.
export function isBlockedAddress(address) {
    const family = net.isIP(address);
    if (family === 0) {
        return true;
    }

    if (family === 6 && mapped.check(address, 'ipv6')) {
        return true;
    }

    return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

const safeLookup = (isBlocked) => (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) {
            return callback(err);
        }

        const allowed = addresses.filter((entry) => !isBlocked(entry.address));
        if (allowed.length === 0) {
            return callback(new AltArtImageError(ImageErrors.unreachable));
        }

        if (options.all) {
            return callback(null, allowed);
        }

        callback(null, allowed[0].address, allowed[0].family);
    });
};

export function readImageUrl(value) {
    if (typeof value !== 'string' || value.length > 2000) {
        return undefined;
    }

    let url;
    try {
        url = new URL(value.trim());
    } catch {
        return undefined;
    }

    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
        ? url
        : undefined;
}

function request(url, signal, isBlocked) {
    return new Promise((resolve, reject) => {
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (net.isIP(host) && isBlocked(host)) {
            return reject(new AltArtImageError(ImageErrors.unreachable));
        }

        const client = url.protocol === 'https:' ? https : http;
        const req = client.get(
            url,
            {
                lookup: safeLookup(isBlocked),
                signal,
                headers: { Accept: 'image/png,image/jpeg;q=0.9,*/*;q=0.1' }
            },
            resolve
        );
        req.on('error', reject);
    });
}

function readBody(res, maxBytes) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let length = 0;

        res.on('data', (chunk) => {
            length += chunk.length;
            if (length > maxBytes) {
                res.destroy();
                reject(new AltArtImageError(ImageErrors.tooLarge));
                return;
            }

            chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
    });
}

export async function fetchRemoteImage(
    value,
    { maxBytes = MaxImageBytes, timeoutMs = TimeoutMs, isBlocked = isBlockedAddress } = {}
) {
    let url = readImageUrl(value);
    if (!url) {
        throw new AltArtImageError(ImageErrors.badUrl);
    }

    const signal = AbortSignal.timeout(timeoutMs);

    try {
        for (let redirects = 0; ; redirects++) {
            const res = await request(url, signal, isBlocked);

            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                const next =
                    redirects < MaxRedirects &&
                    readImageUrl(new URL(res.headers.location, url).href);
                if (!next) {
                    throw new AltArtImageError(ImageErrors.unreachable);
                }

                url = next;
                continue;
            }

            if (res.statusCode !== 200) {
                res.resume();
                throw new AltArtImageError(ImageErrors.notFound);
            }

            if (Number(res.headers['content-length']) > maxBytes) {
                res.resume();
                throw new AltArtImageError(ImageErrors.tooLarge);
            }

            return await readBody(res, maxBytes);
        }
    } catch (err) {
        if (err instanceof AltArtImageError) {
            throw err;
        }

        throw new AltArtImageError(ImageErrors.unreachable);
    }
}

export function artSize(cardType) {
    return cardType === 'plot' ? LandscapeSize : PortraitSize;
}

// Re-encoding to a fresh PNG at card size drops anything else the file carried
export async function prepareArtImage(buffer, cardType) {
    const info = readImageInfo(buffer);
    if (!info || !ReadableTypes.includes(info.type)) {
        throw new AltArtImageError(ImageErrors.unreadable);
    }

    if (info.width > MaxSourcePixels || info.height > MaxSourcePixels) {
        throw new AltArtImageError(ImageErrors.tooLarge);
    }

    let image;
    try {
        image = await Jimp.read(buffer);
    } catch {
        throw new AltArtImageError(ImageErrors.unreadable);
    }

    const size = artSize(cardType);
    image.cover({ w: size.width, h: size.height });

    return {
        image: await image.getBuffer('image/png'),
        width: size.width,
        height: size.height
    };
}

export async function loadArtImage(url, cardType) {
    return prepareArtImage(await fetchRemoteImage(url), cardType);
}

export function newPublicId() {
    return crypto.randomBytes(16).toString('base64url');
}

export async function saveArtImage(imageDir, publicId, image) {
    await mkdir(imageDir, { recursive: true });
    await writeFile(path.join(imageDir, `${publicId}.png`), image);
}
