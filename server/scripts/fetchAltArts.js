/*eslint no-console:0 */
import { existsSync } from 'fs';
import path from 'path';
import commandLineArgs from 'command-line-args';

import db from '../db/index.js';
import ServiceFactory from '../services/ServiceFactory.js';
import { loadArtImage, saveArtImage } from '../altArtImages.js';

// Downloads every alt art whose image is missing, such as on a new environment or volume. Images
// keep their file names, so pages and games already using them keep working.
const configService = ServiceFactory.configService();
const options = commandLineArgs([
    {
        name: 'image-dir',
        type: String,
        defaultValue: configService.getValue('altArts')?.imageDir || 'public/img/alt-arts'
    },
    { name: 'all', type: Boolean, defaultValue: false }
]);

const imageDir = options['image-dir'];
const arts = await ServiceFactory.altArtService(configService).getArts();
let fetched = 0;
let failed = 0;

for (const art of arts) {
    if (!options.all && existsSync(path.join(imageDir, `${art.publicId}.png`))) {
        continue;
    }

    try {
        const { image } = await loadArtImage(art.sourceUrl, art.cardType);
        await saveArtImage(imageDir, art.publicId, image);
        fetched++;
        console.log(`Downloaded ${art.cardName} · ${art.occasion}`);
    } catch (err) {
        failed++;
        console.log(`Could not download ${art.cardName} · ${art.occasion}: ${err.message}`);
    }
}

console.log(`${arts.length} alt arts, ${fetched} downloaded, ${failed} failed`);
await db.shutdown();
process.exitCode = failed > 0 ? 1 : 0;
