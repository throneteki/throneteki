import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AccountsView from '../../client/pages/AltArtAdmin/AccountsView';
import SendRow from '../../client/pages/AltArtAdmin/SendRow';
import { advanceMockSend, createMockAccounts, createMockSends } from '../../client/dev/mockData';
import { isActiveSend } from '../../client/dev/mockAltArtSends';

const rowsOf = (count) =>
    createMockAccounts(count).map((account, index) => ({
        name: account.username,
        group: index % 10 === 0 ? 'chosen' : 'other'
    }));

const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));

const listItems = (html) => (html.match(/<li/g) ?? []).length;

const sendRow = (send) =>
    render(SendRow, { send, pending: undefined, onRetry: () => {}, onRetryEmails: () => {} });

describe('alt art send views', function () {
    it('should show a short account list whole, without a search or pages', function () {
        const html = render(AccountsView, { label: 'accounts', rows: rowsOf(50) });

        expect(listItems(html)).toBe(50);
        expect(html).not.toContain('Search usernames');
        expect(html).not.toContain('Previous page');
    });

    it('should give a long account list a search and filters, and page it 100 at a time', function () {
        const html = render(AccountsView, {
            label: 'accounts',
            rows: rowsOf(3214)
        });

        expect(html).toContain('Search usernames');
        expect(html).toContain('chosen (322)');
        expect(listItems(html)).toBeGreaterThanOrEqual(100);
        expect(html).toContain('player0100');
        expect(html).not.toContain('player0101');
        expect(html).toContain('1–100 of 3,214');
        expect(html).toContain('Previous page');
    });

    it('should not page a list of exactly 100', function () {
        const html = render(AccountsView, { label: 'accounts', rows: rowsOf(100) });

        expect(html).toContain('player0100');
        expect(html).not.toContain('Previous page');
    });

    it('should show a send’s progress, with a retry only for what failed', function () {
        const [running, failed, done] = createMockSends();

        expect(sendRow(running)).toContain('750 / 3,214');
        expect(sendRow(running)).toContain('Sending');
        expect(sendRow(running)).not.toContain('Retry');
        expect(sendRow(failed)).toContain('Retry send');
        expect(sendRow(failed)).toContain('Retry 15 failed emails');
        expect(sendRow(failed)).toContain('Stopped after 500 of 1,200 accounts.');
        expect(sendRow(done)).toContain('Done');
        expect(sendRow({ ...done, note: 'Launch gift' })).toContain('Admin note: Launch gift');
    });

    it('should treat a send as worth watching until it is done and no email is still to go', function () {
        const [running, failed, done] = createMockSends();

        expect([running, failed, done].map(isActiveSend)).toEqual([true, true, false]);
        expect(isActiveSend({ ...done, emailsSent: 44 })).toBe(true);
        expect(isActiveSend({ ...done, emailsSent: 40, emailsFailed: 5 })).toBe(false);
    });

    it('should move a mock send on by a batch, then finish it', function () {
        const [running] = createMockSends();
        let send = running;
        for (let tick = 0; tick < 20; tick++) {
            send = advanceMockSend(send, 1);
        }

        expect(advanceMockSend(running, 1).processed).toBe(1000);
        expect(send).toEqual(expect.objectContaining({ status: 'done', processed: 3214 }));
    });
});
