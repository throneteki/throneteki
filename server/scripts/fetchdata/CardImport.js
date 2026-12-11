/*eslint no-console:0 */

import fs from 'fs';

import { mkdirp } from 'mkdirp';
import path from 'path';
import db from '../../db/index.js';
import ServiceFactory from '../../services/ServiceFactory.js';

class CardImport {
    constructor(dataSource, imageSource, imageDir, altArtImport) {
        this.dataSource = dataSource;
        this.imageSource = imageSource;
        this.imageDir = imageDir;
        this.altArtImport = altArtImport;
        this.cardService = ServiceFactory.cardService();
    }

    async import() {
        try {
            await Promise.all([this.importCards(), this.importPacks()]);
        } catch (e) {
            console.log('Unable to fetch data', e);
        } finally {
            await db.shutdown();
        }
    }

    async importCards() {
        let cards = await this.dataSource.getCards();

        await this.cardService.replaceCards(cards);

        console.info(cards.length + ' cards fetched');

        await this.fetchImages(cards);
        await this.altArtImport?.import();
    }

    fetchImages(cards) {
        mkdirp(this.imageDir);

        let i = 0;

        for (let card of cards) {
            let imagePath = path.join(this.imageDir, card.code + '.png');

            if (!fs.existsSync(imagePath) || this.isWorkInProgress(card)) {
                setTimeout(() => {
                    this.imageSource.fetchImage(card, imagePath);
                }, i++ * 200);
            }
        }
    }

    isWorkInProgress(card) {
        let pack = this.imageSource.packs.find((pack) => pack.code === card.packCode);
        return pack && pack.workInProgress;
    }
    async importPacks() {
        let packs = await this.dataSource.getPacks();

        await this.cardService.replacePacks(packs);

        console.info(packs.length + ' packs fetched');
    }
}

export default CardImport;
