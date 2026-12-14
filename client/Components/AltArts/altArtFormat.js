import moment from 'moment';
import { Constants } from '../../constants';
import { loadBitmap } from '../../imageEncoding';
import { AltArtImageTypes, ImageMessages, MaxAltArtBytes } from '../../../shared/altArts';

export {
    AltArtImageTypes,
    ImageMessages,
    artImageError,
    artImageWarnings,
    artSize,
    isLandscape
} from '../../../shared/altArts';

export const ArtStatusLabels = { draft: 'Draft', active: 'Active', retired: 'Retired' };

export const errorMessage = (err, fallback) =>
    err?.data?.message || (typeof err === 'string' ? err : err?.message) || fallback;

const asSentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);

// "Couldn't save the art." then the server's reason, or a nudge to try again
export const failureMessage = (action, err) => {
    const reason = errorMessage(err, '');

    return `Couldn’t ${action}. ${reason ? asSentence(reason) : 'Try again.'}`;
};

export const formatDay = (timestamp) => (timestamp ? moment(timestamp).format('D MMM YYYY') : '');

export const formatDayTime = (timestamp) => moment(timestamp).format('D MMM YYYY, H:mm');

export const formatCount = (value) => value.toLocaleString('en');

export const accountsLabel = (count) =>
    `${formatCount(count)} ${count === 1 ? 'account' : 'accounts'}`;

// Matches the server's list of sends worth watching: only 'done' drops off it
export const sendPhase = (send) => {
    if (['running', 'failed'].includes(send.status)) {
        return send.status;
    }

    return send.emailsSent + send.emailsFailed < send.emailsTotal ? 'emailing' : 'done';
};

// A date input's day, as the last moment of that day in UTC
export const endOfDayIso = (dateInput) =>
    dateInput ? moment.utc(dateInput, 'YYYY-MM-DD', true).endOf('day').toISOString() : null;

export const grantStatus = (grant) => {
    if (grant.status === 'pending') {
        return grant.userId
            ? { label: 'Waiting', tone: 'warning' }
            : { label: 'Unused code', tone: undefined };
    }

    return {
        redeemed: { label: 'Redeemed', tone: 'success' },
        expired: { label: 'Expired', tone: undefined },
        revoked: { label: 'Revoked', tone: 'danger' }
    }[grant.status];
};

export const grantMethod = (grant) => {
    if (!grant.viaCode) {
        return 'Direct';
    }

    return grant.username && grant.status === 'pending'
        ? `Code ··${grant.codeHint} · locked`
        : `Code ··${grant.codeHint}`;
};

const factionName = (code) =>
    Object.values(Constants.Factions).find((faction) => faction.value === code)?.name;

// Every card that can have alt art, labelled as ThronesDB does (the pack only when a name repeats).
// Searching matches the card name alone.
export const artCardItems = (cards) => {
    if (!cards) {
        return [];
    }

    const items = Object.values(cards)
        .filter((card) => card.type !== 'title')
        .map((card) => ({
            id: card.code,
            type: card.type,
            label: card.label ?? card.name,
            search: card.name.toLowerCase()
        }));

    for (const faction of Object.values(Constants.Factions)) {
        items.push({
            id: faction.value,
            type: 'faction',
            label: faction.name,
            search: faction.name.toLowerCase()
        });
    }

    return items.sort((a, b) => a.label.localeCompare(b.label));
};

export const MatchLimit = 50;

// Short lists show whole; long ones wait for two letters, so only a page of options is drawn
export const matchItems = (items, query) => {
    const text = query.trim().toLowerCase();
    if (items.length > MatchLimit && text.length < 2) {
        return [];
    }

    const matches = [];
    for (const item of items) {
        if ((item.search ?? item.label.toLowerCase()).includes(text)) {
            matches.push(item);
            if (matches.length === MatchLimit) {
                break;
            }
        }
    }

    return matches;
};

export const cardTypeOf = (cards, code) => (factionName(code) ? 'faction' : cards?.[code]?.type);

export const artLabel = (art) => `${art.cardName || art.cardCode} · ${art.occasion}`;

export const cardNameOf = (cards, code) => factionName(code) ?? cards?.[code]?.name;

export const cardLabelOf = (cards, code) =>
    factionName(code) ?? cards?.[code]?.label ?? cards?.[code]?.name;

// The chosen file's size, read once. How it suits the card is worked out from it, as the card can
// change.
export const readArtImage = async (file) => {
    if (file.size > MaxAltArtBytes) {
        throw new Error(ImageMessages.fileTooLarge);
    }

    if (!AltArtImageTypes.includes(file.type)) {
        throw new Error(ImageMessages.unsupported);
    }

    let bitmap;
    try {
        bitmap = await loadBitmap(file);
    } catch {
        throw new Error(ImageMessages.unreadable);
    }

    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();

    return size;
};
