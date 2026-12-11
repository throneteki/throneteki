import moment from 'moment';
import logger from '../log.js';

const escapeHtml = (value) =>
    String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

export function renderAltArtEmail({ appName, publicUrl, username, art, expiresAt }) {
    const altArtsUrl = `${publicUrl}/alt-arts`;
    const logoUrl = `${publicUrl}/email/logo.png`;
    const imageUrl = `${publicUrl}/img/cards/alts/${art.publicId}-small.png`;
    const cardName = art.cardName || art.cardCode;
    const expiry = expiresAt ? moment.utc(expiresAt).format('D MMMM YYYY') : undefined;

    const subject = `You've received an alternate art for ${cardName}`;

    const text =
        `Hi ${username},\n\n` +
        `You've received an alternate art for ${cardName}` +
        (art.occasion ? `, from ${art.occasion}` : '') +
        '.\n' +
        (art.description ? `${art.description}\n` : '') +
        '\n' +
        `Redeem it in Alt Arts: ${altArtsUrl}\n` +
        (expiry ? `It can be redeemed until ${expiry}.\n` : '') +
        `\n${appName} team\n\n` +
        `You're getting this because an alternate art was sent to your ${appName} account.\n`;

    const ink = '#2a1f14';
    const gold = '#8a6424';
    const parchment = '#f3e9cf';
    const serif = "Georgia,'Times New Roman',serif";
    const landscape = art.cardType === 'plot';
    const [width, height] = landscape ? [262, 190] : [190, 262];

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#1a140d;font-family:${serif};color:${ink};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1a140d;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${parchment};border:4px double ${gold};border-radius:6px;">
<tr><td align="center" style="background:${ink};padding:18px 28px;">
<a href="${escapeHtml(publicUrl)}" style="text-decoration:none;"><img src="${escapeHtml(logoUrl)}" width="300" height="20" alt="${escapeHtml(appName)}" style="display:block;margin:0 auto;width:300px;max-width:100%;height:auto;border:0;color:${parchment};font-size:14px;"></a>
</td></tr>
<tr><td align="center" style="padding:28px 28px 8px;">
<p style="font-size:18px;line-height:26px;font-style:italic;margin:0 0 18px;">Hi ${escapeHtml(username)}, you've received an alternate art.</p>
<img src="${escapeHtml(imageUrl)}" width="${width}" height="${height}" alt="${escapeHtml(`Alternate art for ${cardName}`)}" style="display:block;margin:0 auto;border:0;border-radius:8px;">
<div style="font-size:22px;line-height:28px;font-weight:700;padding-top:16px;">${escapeHtml(cardName)}</div>
${art.occasion ? `<div style="font-size:16px;line-height:22px;color:${gold};">${escapeHtml(art.occasion)}</div>` : ''}
${art.description ? `<p style="font-size:15px;line-height:21px;margin:8px 0 0;">${escapeHtml(art.description)}</p>` : ''}
${expiry ? `<p style="font-size:14px;line-height:20px;margin:12px 0 0;">Redeem it by ${escapeHtml(expiry)}.</p>` : ''}
</td></tr>
<tr><td align="center" style="padding:24px 28px 36px;">
<a href="${escapeHtml(altArtsUrl)}" style="display:inline-block;background:${ink};color:${parchment};font-size:17px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:999px;">Open Alt Arts</a>
</td></tr>
</table>
<p style="max-width:520px;font-size:12px;line-height:18px;color:#a8987a;margin:20px auto 0;">You're getting this because an alternate art was sent to your ${escapeHtml(appName)} account.</p>
</td></tr>
</table>
</body>
</html>
`;

    return { subject, text, html };
}

class AltArtEmailService {
    constructor(configService, emailService, altArtService) {
        this.configService = configService;
        this.emailService = emailService;
        this.altArtService = altArtService;
    }

    // Emails are a courtesy: the grant stands, and shows in Alt Arts, whether or not one is sent
    async sendGrantEmails(art, recipients, expiresAt) {
        const appName = this.configService.getValue('appName') || 'The Iron Throne';
        const publicUrl = (this.configService.getValue('origin') || '').replace(/\/+$/, '');

        for (const user of recipients) {
            if (!user.verified || !user.email) {
                continue;
            }

            const { subject, text, html } = renderAltArtEmail({
                appName,
                publicUrl,
                username: user.username,
                art,
                expiresAt
            });

            try {
                if (await this.emailService.sendEmail(user.email, subject, text, { html })) {
                    await this.altArtService.markEmailSent(user.grantId);
                } else {
                    logger.warn('Alt art email to %s was not sent', user.username);
                }
            } catch (err) {
                logger.error('Error sending alt art email to %s %s', user.username, err);
            }
        }
    }
}

export default AltArtEmailService;
