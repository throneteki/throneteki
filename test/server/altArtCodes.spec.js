import {
    codeHint,
    formatCode,
    generateCode,
    hashCode,
    normaliseCode
} from '../../server/altArtCodes.js';

describe('alt art codes', function () {
    it('should generate 20 characters of Crockford base32, different each time', function () {
        const codes = Array.from({ length: 200 }, () => generateCode());

        for (const code of codes) {
            expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{20}$/);
        }

        expect(new Set(codes).size).toBe(200);
    });

    it('should format a code in groups of five', function () {
        expect(formatCode('ABCDE12345FGHJK67890')).toBe('ABCDE-12345-FGHJK-67890');
    });

    it('should read a code however it is typed', function () {
        expect(normaliseCode(' abcde-12345 fghjk-6789o ')).toBe('ABCDE12345FGHJK67890');
        expect(normaliseCode('ABCDE-I2345-FGHJK-L7890')).toBe('ABCDE12345FGHJK17890');
    });

    it('should refuse codes of the wrong length or with letters that are never used', function () {
        expect(normaliseCode('ABCDE-12345-FGHJK')).toBeUndefined();
        expect(normaliseCode('ABCDE-12345-FGHJK-6789U')).toBeUndefined();
        expect(normaliseCode(undefined)).toBeUndefined();
    });

    it('should hash with the secret and give the last four characters as the hint', function () {
        expect(hashCode('one', 'ABCDE12345FGHJK67890')).not.toBe(
            hashCode('two', 'ABCDE12345FGHJK67890')
        );
        expect(codeHint('ABCDE12345FGHJK67890')).toBe('7890');
    });
});
