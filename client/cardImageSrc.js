import { Constants } from './constants';

// An art is an alt art's public id, or (for the admin's preview of an image not saved yet) the
// image's own address. Public ids never contain a slash.
const altArtSrc = (art) => (art.includes('/') ? art : `/img/alt-arts/${art}.png`);

export const cardImageSrc = (code, art) =>
    art ? altArtSrc(art) : Constants.FactionsImagePaths[code] || `/img/cards/${code}.png`;
