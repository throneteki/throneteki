import { defineConfig, devices } from '@playwright/test';

const port = 5199;

// Board animation tests: the dev page's board, fed by the real engine (test/board). Needs `npx playwright install
// chromium` once.
export default defineConfig({
    testDir: 'test/board',
    testMatch: '**/*.pw.js',
    outputDir: 'testoutput/playwright',
    fullyParallel: false,
    workers: 1,
    timeout: 60000,
    reporter: [['list']],
    use: {
        baseURL: `http://localhost:${port}`,
        trace: 'retain-on-failure'
    },
    webServer: {
        command: `npx vite serve --port ${port} --strictPort`,
        url: `http://localhost:${port}`,
        reuseExistingServer: true,
        stdout: 'ignore',
        stderr: 'ignore',
        timeout: 120000
    },
    projects: [
        {
            name: 'desktop',
            use: { ...devices['Desktop Chrome'], viewport: { width: 1600, height: 950 } }
        },
        { name: 'phone', use: { ...devices['Pixel 7'], browserName: 'chromium' } }
    ]
});
