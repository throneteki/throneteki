import { Constants } from './constants';

export const cardImageSrc = (code, art) =>
    art
        ? `/img/alt-arts/${art}.png`
        : Constants.FactionsImagePaths[code] || `/img/cards/${code}.png`;
