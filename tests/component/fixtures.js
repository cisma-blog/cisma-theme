// Shared Playwright test fixtures: console/pageerror enforcement and WCAG 2.2 AA axe-core builder.
import { test as base, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

function matchesAllowed(message, allowList) {
    return allowList.some((pattern) => (
        pattern instanceof RegExp ? pattern.test(message) : message.includes(pattern)
    ));
}

export function createAxeBuilder(page) {
    return new AxeBuilder({ page }).withTags(WCAG_TAGS);
}

export const test = base.extend({
    allowConsoleErrors: [[], { option: true }],

    failOnConsoleErrors: [async ({ page, allowConsoleErrors }, use) => {
        const errors = [];
        const onPageError = (err) => {
            const msg = `pageerror: ${err.message}`;
            if (!matchesAllowed(msg, allowConsoleErrors)) errors.push(msg);
        };
        const onConsole = (message) => {
            const text = message.text();
            if (message.type() === 'warning' && text.startsWith('[cisma]')) {
                const msg = `console.warn: ${text}`;
                if (!matchesAllowed(msg, allowConsoleErrors)) errors.push(msg);
                return;
            }
            if (message.type() !== 'error') return;
            const msg = `console: ${text}`;
            if (!matchesAllowed(msg, allowConsoleErrors)) errors.push(msg);
        };

        page.on('pageerror', onPageError);
        page.on('console', onConsole);
        try {
            await use();
        } finally {
            page.off('pageerror', onPageError);
            page.off('console', onConsole);
        }
        expect(errors, errors.join('\n')).toEqual([]);
    }, { auto: true }],

    makeAxeBuilder: async ({ page }, use) => {
        await use(() => createAxeBuilder(page));
    },
});

export { expect };
