/*eslint no-console:0 */
import { parseArgs } from 'util';

import db from '../db/index.js';
import { readSendOptions } from '../api/altArts.js';
import ConfigService from '../services/ConfigService.js';
import EmailService from '../services/EmailService.js';
import AltArtService from '../services/AltArtService.js';
import AltArtEmailService from '../services/AltArtEmailService.js';

// Sends an alt art to every verified, enabled account, and emails grants still waiting for one.
// See docs/alt-art-plan.md for the options and the order to run them in.

const { values: options } = parseArgs({
    options: {
        art: { type: 'string' },
        everyone: { type: 'boolean', default: false },
        emails: { type: 'boolean', default: false },
        by: { type: 'string' },
        expires: { type: 'string' },
        message: { type: 'string' },
        note: { type: 'string' },
        'per-second': { type: 'string', default: '10' },
        apply: { type: 'boolean', default: false }
    }
});

const DatePattern = /^\d{4}-\d{2}-\d{2}$/;
const IdPattern = /^\d{1,18}$/;

async function findSender(username) {
    const rows = await db.query(
        `SELECT u.id::text AS id FROM users u
        WHERE lower(u.username) = lower($1) AND EXISTS (
            SELECT 1 FROM user_permissions p WHERE p.user_id = u.id AND p.permission = 'canManageAltArts')`,
        [username]
    );
    if (rows.length === 0) {
        throw new Error(`--by must name an account that can manage alt arts: ${username} can't`);
    }

    return rows[0].id;
}

async function sendToEveryone(service) {
    if (!options.by) {
        throw new Error('--by is needed with --everyone: the account the art is sent by');
    }

    if (options.expires && !DatePattern.test(options.expires)) {
        throw new Error('--expires must be a date, such as 2027-01-31');
    }

    const { options: sendOptions, error } = readSendOptions({
        expiresAt: options.expires ? `${options.expires}T23:59:59.999Z` : undefined,
        message: options.message,
        note: options.note
    });
    if (error) {
        throw new Error(error);
    }

    const senderId = await findSender(options.by);
    const { total, sample } = await service.countEveryoneWithout(options.art);
    console.info(`${total} accounts don't have this art yet, such as ${sample.join(', ') || '-'}`);

    if (!options.apply) {
        console.info(`Would send the art to ${total} accounts`);

        return;
    }

    const sent = await service.grantToEveryone(options.art, sendOptions, senderId);
    console.info(`Sent the art to ${sent} accounts. Run with --emails to email them.`);
}

async function sendEmails(service) {
    const configService = new ConfigService();
    const emailService = new AltArtEmailService(
        configService,
        new EmailService(configService),
        service
    );
    const result = await emailService.sendWaiting({
        artId: options.art,
        dryRun: !options.apply,
        perSecond: Number(options['per-second']) || 10,
        progress: (message) => console.info(message)
    });

    if (!options.apply) {
        console.info(`Would email ${result.waiting} players`);

        return;
    }

    console.info(`Sent ${result.sent} emails, ${result.failed} failed`);
    if (result.failed > 0) {
        process.exitCode = 1;
    }
}

async function main() {
    if (options.everyone === options.emails) {
        throw new Error('Give one of --everyone or --emails');
    }

    if (options.art !== undefined && !IdPattern.test(options.art)) {
        throw new Error('--art must be an art id');
    }

    if (options.everyone && !options.art) {
        throw new Error('--art is needed with --everyone');
    }

    const service = new AltArtService(new ConfigService());
    await (options.everyone ? sendToEveryone(service) : sendEmails(service));

    if (!options.apply) {
        console.info('Nothing was changed. Run again with --apply to do it.');
    }
}

main()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => db.shutdown());
