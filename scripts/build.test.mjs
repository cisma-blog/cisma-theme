// Build pipeline unit tests exercising the deep buildTheme() interface against temp directories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTheme } from './build.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'cisma-build-test-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

test('stray brace in CSS fails buildTheme() via esbuild warning escalation', async () => {
    const entry = path.join(dir, 'broken.css');
    const outDir = path.join(dir, 'broken-out');
    writeFileSync(entry, 'a { color: red; } }\nb { color: blue; }\n');
    await assert.rejects(
        buildTheme({
            cssEntry: entry,
            mainEntry: null,
            prefsEntry: null,
            outDir,
            preloadPath: null,
            logLevel: 'silent',
        }),
        /Unexpected "}"/,
    );
    assert.ok(!existsSync(`${outDir}.next`));
});

test('buildTheme() swaps atomically, cleans stale files, and preserves CSS fallback content', async () => {
    const entry = path.join(dir, 'ok.css');
    const outDir = path.join(dir, 'swap-out');
    mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
    writeFileSync(path.join(outDir, 'fonts/stale-OLD.woff2'), 'old');
    writeFileSync(entry, 'hr::before { content: "∗ ∗ ∗"; content: "∗ ∗ ∗" / ""; }\n');

    await buildTheme({
        cssEntry: entry,
        mainEntry: null,
        prefsEntry: null,
        outDir,
        preloadPath: null,
        logLevel: 'silent',
    });

    const css = readFileSync(path.join(outDir, 'screen.css'), 'utf8');
    assert.match(css, /content:\s*"[^"]+";\s*content:\s*"[^"]+"\s*\/\s*""/);
    assert.ok(!existsSync(path.join(outDir, 'fonts/stale-OLD.woff2')));
    assert.ok(!existsSync(`${outDir}.next`));
    assert.ok(!existsSync(path.join(outDir, 'screen.css.map')));
});

test('real theme build imports every CSS file, strips non-Latin/woff/maps, and writes font-preload.hbs', async () => {
    const outDir = path.join(dir, 'real-built');
    const preloadPath = path.join(dir, 'font-preload.hbs');
    const { metafile } = await buildTheme({
        rootDir: repoRoot,
        outDir,
        preloadPath,
        logLevel: 'silent',
    });

    // Every CSS file under base/, components/, and layouts/ must appear in esbuild metafile inputs
    const cssDir = path.join(repoRoot, 'theme/assets/css');
    const inputs = new Set(Object.keys(metafile.inputs).map((f) => path.resolve(f)));
    const missing = [];
    for (const folder of ['base', 'components', 'layouts']) {
        for (const file of readdirSync(path.join(cssDir, folder)).filter((f) => f.endsWith('.css')).sort()) {
            const abs = path.join(cssDir, folder, file);
            if (!inputs.has(abs)) missing.push(`${folder}/${file}`);
        }
    }
    assert.deepEqual(missing, []);

    // Font diet & production hygiene: zero cyrillic/greek/vietnamese, zero .woff, zero .map
    const builtFiles = readdirSync(outDir, { recursive: true }).map(String);
    assert.deepEqual(builtFiles.filter((f) => /(cyrillic|greek|vietnamese)/i.test(f)), []);
    assert.deepEqual(builtFiles.filter((f) => f.endsWith('.woff')), []);
    assert.deepEqual(builtFiles.filter((f) => f.endsWith('.map')), []);

    // font-preload.hbs generated and points to files that exist in outDir
    const preload = readFileSync(preloadPath, 'utf8');
    const hrefs = [...preload.matchAll(/built\/(fonts\/[^"]+\.woff2)/g)].map((m) => m[1]);
    assert.equal(hrefs.length, 3);
    for (const rel of hrefs) assert.ok(existsSync(path.join(outDir, rel)), rel);
});

test('buildStamp returns unknown outside CI and throws in CI when git SHA cannot be resolved', async () => {
    const noGitDir = mkdtempSync(path.join(tmpdir(), 'cisma-nogit-'));
    const entry = path.join(noGitDir, 'ok.css');
    const outDir = path.join(noGitDir, 'out');
    writeFileSync(entry, 'a { color: inherit; }\n');

    const prevCI = process.env.CI;
    const prevSha = process.env.GITHUB_SHA;
    const restoreEnv = () => {
        if (prevCI === undefined) delete process.env.CI;
        else process.env.CI = prevCI;
        if (prevSha === undefined) delete process.env.GITHUB_SHA;
        else process.env.GITHUB_SHA = prevSha;
    };

    try {
        delete process.env.CI;
        delete process.env.GITHUB_SHA;
        const { stamp } = await buildTheme({
            rootDir: noGitDir,
            cssEntry: entry,
            mainEntry: null,
            prefsEntry: null,
            outDir,
            preloadPath: null,
            logLevel: 'silent',
        });
        assert.equal(stamp, 'cisma-build unknown');

        for (const ciVal of ['false', '0']) {
            process.env.CI = ciVal;
            delete process.env.GITHUB_SHA;
            const res = await buildTheme({
                rootDir: noGitDir,
                cssEntry: entry,
                mainEntry: null,
                prefsEntry: null,
                outDir,
                preloadPath: null,
                logLevel: 'silent',
            });
            assert.equal(res.stamp, 'cisma-build unknown', `CI=${ciVal}`);
        }

        process.env.CI = 'true';
        process.env.GITHUB_SHA = 'abcdef1234567';
        const shaRes = await buildTheme({
            rootDir: noGitDir,
            cssEntry: entry,
            mainEntry: null,
            prefsEntry: null,
            outDir,
            preloadPath: null,
            logLevel: 'silent',
        });
        assert.equal(shaRes.stamp, 'cisma-build abcdef1234567');

        process.env.CI = 'false';
        process.env.GITHUB_SHA = 'not-a-sha';
        await assert.rejects(
            buildTheme({
                rootDir: noGitDir,
                cssEntry: entry,
                mainEntry: null,
                prefsEntry: null,
                outDir,
                preloadPath: null,
                logLevel: 'silent',
            }),
            /GITHUB_SHA/i,
        );

        process.env.CI = 'true';
        delete process.env.GITHUB_SHA;
        await assert.rejects(
            buildTheme({
                rootDir: noGitDir,
                cssEntry: entry,
                mainEntry: null,
                prefsEntry: null,
                outDir,
                preloadPath: null,
                logLevel: 'silent',
            }),
            /CI.*GITHUB_SHA|commit SHA/i,
        );
    } finally {
        restoreEnv();
        rmSync(noGitDir, { recursive: true, force: true });
    }
});
