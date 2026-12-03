import http from 'http';
import { Jimp } from 'jimp';
import {
    ImageErrors,
    fetchRemoteImage,
    isBlockedAddress,
    prepareArtImage
} from '../../server/altArtImages.js';

async function makeImage(width, height, mime = 'image/png') {
    return new Jimp({ width, height, color: 0x336699ff }).getBuffer(mime);
}

describe('alt art images', function () {
    describe('blocked addresses', function () {
        it('should block loopback, private, link-local and mapped addresses', function () {
            for (const address of [
                '127.0.0.1',
                '10.1.2.3',
                '172.20.0.5',
                '192.168.1.1',
                '169.254.169.254',
                '0.0.0.0',
                '::1',
                'fd00::1',
                'fe80::1',
                '::ffff:127.0.0.1',
                'not an address'
            ]) {
                expect(isBlockedAddress(address)).toBe(true);
            }
        });

        it('should allow public addresses', function () {
            for (const address of ['104.16.1.1', '8.8.8.8', '2606:4700::1111']) {
                expect(isBlockedAddress(address)).toBe(false);
            }
        });
    });

    describe('fetching', function () {
        beforeAll(async function () {
            this.png = await makeImage(10, 10);
            this.server = http.createServer((req, res) => {
                const routes = {
                    '/art.png': () => res.writeHead(200).end(this.png),
                    '/needs-agent.png': () =>
                        req.headers['user-agent']
                            ? res.writeHead(200).end(this.png)
                            : res.writeHead(403).end(),
                    '/created.png': () => res.writeHead(201).end(this.png),
                    '/private.png': () => res.writeHead(403).end(),
                    '/busy.png': () => res.writeHead(429).end(),
                    '/broken.png': () => res.writeHead(503).end(),
                    '/page': () =>
                        res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html></html>'),
                    '/unlabelled-page': () => res.writeHead(200).end('  <!doctype html><html>'),
                    '/hop4': () => res.writeHead(302, { Location: '/hop3' }).end(),
                    '/hop3': () => res.writeHead(302, { Location: '/hop2' }).end(),
                    '/hop2': () => res.writeHead(302, { Location: '/hop1' }).end(),
                    '/hop1': () => res.writeHead(302, { Location: '/art.png' }).end(),
                    '/big.png': () => res.writeHead(200).end(Buffer.alloc(2048)),
                    '/to-art': () => res.writeHead(302, { Location: '/art.png' }).end(),
                    '/to-internal': () =>
                        res.writeHead(302, { Location: 'http://10.0.0.1/art.png' }).end(),
                    '/loop': () => res.writeHead(302, { Location: '/loop' }).end()
                };

                (routes[req.url] || (() => res.writeHead(404).end()))();
            });
            await new Promise((resolve) => this.server.listen(0, '127.0.0.1', resolve));
            this.base = `http://127.0.0.1:${this.server.address().port}`;
            // The test server is on loopback, so allow only that address
            this.options = { isBlocked: (address) => address !== '127.0.0.1' };
        });

        afterAll(function () {
            this.server.close();
        });

        it('should refuse addresses inside our network by default', async function () {
            await expect(fetchRemoteImage(`${this.base}/art.png`)).rejects.toThrow(
                ImageErrors.unreachable
            );
            await expect(
                fetchRemoteImage(`http://localhost:${this.server.address().port}/art.png`)
            ).rejects.toThrow(ImageErrors.unreachable);
        });

        it('should refuse anything that is not a web address', async function () {
            for (const url of ['ftp://example.com/a.png', 'file:///etc/passwd', 'nonsense']) {
                await expect(fetchRemoteImage(url)).rejects.toThrow(ImageErrors.badUrl);
            }
        });

        it('should download an image, following redirects', async function () {
            expect(await fetchRemoteImage(`${this.base}/to-art`, this.options)).toEqual(this.png);
        });

        it('should refuse a redirect to an internal address, and too many redirects', async function () {
            await expect(
                fetchRemoteImage(`${this.base}/to-internal`, this.options)
            ).rejects.toThrow(ImageErrors.unreachable);
            await expect(fetchRemoteImage(`${this.base}/loop`, this.options)).rejects.toThrow(
                ImageErrors.unreachable
            );
        });

        it('should send a User-Agent, accept any success status and follow four redirects', async function () {
            expect(await fetchRemoteImage(`${this.base}/needs-agent.png`, this.options)).toEqual(
                this.png
            );
            expect(await fetchRemoteImage(`${this.base}/created.png`, this.options)).toEqual(
                this.png
            );
            expect(await fetchRemoteImage(`${this.base}/hop4`, this.options)).toEqual(this.png);
        });

        it('should say what the site answered when it sent no image', async function () {
            await expect(
                fetchRemoteImage(`${this.base}/private.png`, this.options)
            ).rejects.toThrow(ImageErrors.refused(403));
            await expect(fetchRemoteImage(`${this.base}/busy.png`, this.options)).rejects.toThrow(
                ImageErrors.rateLimited
            );
            await expect(fetchRemoteImage(`${this.base}/broken.png`, this.options)).rejects.toThrow(
                ImageErrors.siteError(503)
            );
            await expect(fetchRemoteImage(`${this.base}/page`, this.options)).rejects.toThrow(
                ImageErrors.webPage
            );
            await expect(
                prepareArtImage(
                    await fetchRemoteImage(`${this.base}/unlabelled-page`, this.options),
                    'character'
                )
            ).rejects.toThrow(ImageErrors.webPage);
        });

        it('should report a missing image and one that is too large', async function () {
            await expect(fetchRemoteImage(`${this.base}/gone.png`, this.options)).rejects.toThrow(
                ImageErrors.notFound
            );
            await expect(
                fetchRemoteImage(`${this.base}/big.png`, { ...this.options, maxBytes: 1024 })
            ).rejects.toThrow(ImageErrors.tooLarge);
        });
    });

    describe('preparing', function () {
        it('should re-encode a JPEG as a portrait PNG at card size', async function () {
            const result = await prepareArtImage(
                await makeImage(600, 840, 'image/jpeg'),
                'character'
            );
            const image = await Jimp.read(result.image);

            expect([image.width, image.height]).toEqual([304, 419]);
            expect(result.image.subarray(1, 4).toString()).toBe('PNG');
        });

        it('should make plots landscape', async function () {
            const result = await prepareArtImage(await makeImage(840, 600), 'plot');

            expect([result.width, result.height]).toEqual([419, 304]);
        });

        it('should refuse files that are not PNG or JPEG images', async function () {
            await expect(
                prepareArtImage(Buffer.from('GIF89a', 'ascii'), 'character')
            ).rejects.toThrow(ImageErrors.unreadable);
        });
    });
});
