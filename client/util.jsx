import { Link } from '@heroui/react';
import React from 'react';

const urlMatchingRegex = new RegExp(
    /(?:(?:https?|ftp):\/\/)(?:\S+(?::\S*)?@)?(?:(?!10(?:\.\d{1,3}){3})(?!127(?:\.\d{1,3}){3})(?!169\.254(?:\.\d{1,3}){2})(?!192\.168(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z\u00a1-\uffff0-9]+-?)*[a-z\u00a1-\uffff0-9]+)(?:\.(?:[a-z\u00a1-\uffff0-9]+-?)*[a-z\u00a1-\uffff0-9]+)*(?:\.(?:[a-z\u00a1-\uffff]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?/,
    'ig'
);

export function tryParseJSON(jsonString) {
    try {
        var retObject = JSON.parse(jsonString);

        // Handle non-exception-throwing cases:
        // Neither JSON.parse(false) or JSON.parse(1234) throw errors, hence the type-checking,
        // but... JSON.parse(null) returns null, and typeof null === "object",
        // so we must check for that, too. Thankfully, null is falsey, so this suffices:
        if (retObject && typeof retObject === 'object') {
            return retObject;
        }
    } catch (e) {
        return false;
    }
    return false;
}

function linkLabel(link) {
    try {
        const url = new URL(link);
        return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/$/, '')}`;
    } catch {
        return link;
    }
}

export function getMessageWithLinks(message) {
    const links = message.match(urlMatchingRegex);
    const retMessage = [];

    if (!links || links.length === 0) {
        return message;
    }

    let lastIndex = 0;
    let linkCount = 0;

    for (const link of links) {
        const index = message.indexOf(link, lastIndex);

        retMessage.push(message.substring(lastIndex, index));
        retMessage.push(
            <Link
                key={linkCount++}
                href={link}
                target='_blank'
                rel='noopener noreferrer'
                className='inline wrap-anywhere'
            >
                {linkLabel(link)}
            </Link>
        );

        lastIndex = index + link.length;
    }

    retMessage.push(message.substr(lastIndex, message.length - lastIndex));

    return retMessage;
}

export const downloadBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// sessionStorage key holding the OAuth state for an in-progress Patreon link
export const PatreonStateKey = 'patreonOAuthState';

export const customBackgroundUrl = (token) => `/api/backgrounds/${token}`;
export const bannerImageUrl = (token) => `/api/banners/images/${token}`;

export const ThronesDbStateKey = 'thronesDbOAuthState';

// Ties an OAuth callback to the browser session that started it, so a link started elsewhere is
// rejected. Returns undefined when session storage is unavailable.
export const getOAuthState = (stateKey) => {
    try {
        let state = window.sessionStorage.getItem(stateKey);
        if (!state) {
            state = Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
                byte.toString(16).padStart(2, '0')
            ).join('');
            window.sessionStorage.setItem(stateKey, state);
        }

        return state;
    } catch {
        return undefined;
    }
};
