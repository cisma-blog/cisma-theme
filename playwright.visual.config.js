// Deterministic offline Playwright visual regression configuration (Chromium only, zero Ghost server or network).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: 'tests/visual',
    outputDir: 'tests/.output/visual-results',
    snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}{ext}',
    timeout: 20_000,
    fullyParallel: true,
    retries: 0,
    reporter: process.env.CI ? [['github'], ['list']] : [['list']],
    use: {
        ...devices['Desktop Chrome'],
        timezoneId: 'UTC',
        locale: 'pt-BR',
        trace: 'retain-on-failure',
    },
    expect: {
        toHaveScreenshot: {
            animations: 'disabled',
            maxDiffPixelRatio: 0.002,
        },
        toMatchSnapshot: {
            maxDiffPixelRatio: 0.002,
        },
    },
});
