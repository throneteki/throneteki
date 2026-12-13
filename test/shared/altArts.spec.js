import { ImageMessages, artImageError, artImageWarnings } from '../../shared/altArts.js';

describe('alt art image rules', function () {
    const png = (width, height) => ({ type: 'image/png', width, height });

    it('should only refuse images of another type, or over 6,000 pixels on a side', function () {
        expect(artImageError({ type: 'image/gif', width: 304, height: 419 })).toBe(
            ImageMessages.unsupported
        );
        expect(artImageError(png(6001, 8000))).toBe(ImageMessages.tooManyPixels);
        expect(artImageError(png(6000, 6000))).toBeUndefined();
        expect(artImageError(png(10, 10))).toBeUndefined();
        expect(artImageError({ type: 'image/webp', width: 304, height: 419 })).toBeUndefined();
    });

    it('should not warn about card-shaped images at card size or larger', function () {
        expect(artImageWarnings(png(304, 419), 'character')).toEqual([]);
        expect(artImageWarnings(png(912, 1257), 'character')).toEqual([]);
        expect(artImageWarnings(png(419, 304), 'plot')).toEqual([]);
    });

    it('should allow a scan of a printed card, about 1.3% narrower, without a warning', function () {
        expect(artImageWarnings(png(630, 880), 'character')).toEqual([]);
    });

    it('should warn that an image of another shape will be stretched', function () {
        const [warning, ...rest] = artImageWarnings(png(608, 838), 'plot');

        expect(warning).toBe('Image is not card-shaped (608 × 838) and will be stretched.');
        expect(rest).toEqual([]);
    });

    it('should warn that an image smaller than the card will be enlarged', function () {
        expect(artImageWarnings(png(300, 413), 'character')).toEqual([
            'Image is below 304 × 419 and will be enlarged.'
        ]);
    });

    it('should give both warnings for a small image of another shape', function () {
        expect(artImageWarnings(png(200, 200), 'character')).toHaveLength(2);
    });
});
