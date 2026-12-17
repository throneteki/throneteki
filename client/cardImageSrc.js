import { Constants } from './constants';

// An art is an alt art's public id, or (for the admin's preview of an image not saved yet) the
// image's own address. Public ids never contain a slash. The full image is up to three times card
// size, for the zoomed card; everywhere else uses the card-size one.
export const altArtImageSrc = (art, { full = false } = {}) =>
    art.includes('/') ? art : `/img/cards/alts/${art}-${full ? 'full' : 'small'}.png`;

export const cardImageSrc = (code, art, options) =>
    art
        ? altArtImageSrc(art, options)
        : Constants.FactionsImagePaths[code] || `/img/cards/${code}.png`;
