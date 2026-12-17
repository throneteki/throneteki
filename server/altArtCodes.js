import crypto from 'crypto';

// Crockford base32: no I, L, O or U, so codes can't be misread or spell words
const Alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CodeLength = 20;
const GroupLength = 5;
const HintLength = 4;

export function generateCode() {
    const bytes = crypto.randomBytes(Math.ceil((CodeLength * 5) / 8));
    let bits = 0;
    let value = 0;
    let code = '';

    for (const byte of bytes) {
        value = (value << 8) | byte;
        bits += 8;

        while (bits >= 5 && code.length < CodeLength) {
            bits -= 5;
            code += Alphabet[(value >> bits) & 31];
        }

        value &= (1 << bits) - 1;
    }

    return code;
}

export function formatCode(code) {
    return code.match(new RegExp(`.{1,${GroupLength}}`, 'g')).join('-');
}

export function normaliseCode(input) {
    if (typeof input !== 'string') {
        return undefined;
    }

    const code = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

    if (code.length !== CodeLength || [...code].some((char) => !Alphabet.includes(char))) {
        return undefined;
    }

    return code;
}

export function hashCode(secret, code) {
    return crypto.createHmac('sha256', secret).update(code).digest('hex');
}

export function codeHint(code) {
    return code.slice(-HintLength);
}
