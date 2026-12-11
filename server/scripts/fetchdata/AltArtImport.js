/*eslint no-console:0 */
import path from 'path';

import { AltArtFolder } from '../../altArtImages.js';
import AltArtStorageService from '../../services/AltArtStorageService.js';
import ServiceFactory from '../../services/ServiceFactory.js';

// Restores the images of the alt arts in the database that this server is missing, such as on a
// new volume
class AltArtImport {
    constructor(cardImageDir) {
        const configService = ServiceFactory.configService();

        this.altArtService = ServiceFactory.altArtService(configService);
        this.storage = new AltArtStorageService(configService, {
            imageDir: path.join(cardImageDir, AltArtFolder)
        });
    }

    async import() {
        let arts;
        try {
            arts = await this.altArtService.getArts();
        } catch (err) {
            console.log('Unable to read alt arts', err);
            return;
        }

        let restored = 0;
        let failed = 0;

        for (const art of arts) {
            try {
                if (await this.storage.restore(art)) {
                    restored++;
                }
            } catch (err) {
                failed++;
                console.log(
                    `Could not restore the alt art ${art.publicId} for ${art.cardName}: ${err.message}`
                );
            }
        }

        console.info(`${arts.length} alt arts, ${restored} restored, ${failed} failed`);
    }
}

export default AltArtImport;
