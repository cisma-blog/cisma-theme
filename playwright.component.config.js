// Layer 2 synthetic component tests: run built theme assets in Chromium with ZERO Ghost server or network.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: 'tests/component',
    outputDir: 'tests/.output/component-results',
    timeout: 15_000,
    fullyParallel: true,
    retries: 0,
    reporter: process.env.CI ? [['github'], ['list']] : [['list']],
    use: {
        ...devices['Desktop Chrome'],
        trace: 'retain-on-failure',
    },
});
