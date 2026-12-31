// Build pipeline unit tests exercising the deep buildTheme() interface against temp directories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTheme, copyThemeFiles, zipTheme } from './build.mjs';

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

test('buildStamp honors CISMA_BUILD_SHA (with optional -dirty), prioritizes it over GITHUB_SHA, and rejects malformed values', async () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), 'cisma-sha-'));
    const entry = path.join(tempDir, 'ok.css');
    const outDir = path.join(tempDir, 'out');
    writeFileSync(entry, 'a { color: inherit; }\n');
    // Make a dirty git checkout under tempDir so we prove CISMA_BUILD_SHA never appends +dirty via git status.
    writeFileSync(path.join(tempDir, 'package.json'), '{"name":"tmp"}\n');
    execFileSync('git', ['init', '-q'], { cwd: tempDir });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: tempDir });
    execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tempDir });
    execFileSync('git', ['add', 'package.json'], { cwd: tempDir });
    execFileSync('git', ['commit', '-q', '--no-gpg-sign', '-m', 'init'], { cwd: tempDir });
    writeFileSync(path.join(tempDir, 'package.json'), '{"name":"dirty"}\n');

    const prevCI = process.env.CI;
    const prevCismaSha = process.env.CISMA_BUILD_SHA;
    const prevGithubSha = process.env.GITHUB_SHA;
    const restoreEnv = () => {
        if (prevCI === undefined) delete process.env.CI;
        else process.env.CI = prevCI;
        if (prevCismaSha === undefined) delete process.env.CISMA_BUILD_SHA;
        else process.env.CISMA_BUILD_SHA = prevCismaSha;
        if (prevGithubSha === undefined) delete process.env.GITHUB_SHA;
        else process.env.GITHUB_SHA = prevGithubSha;
    };

    try {
        process.env.CI = 'true';
        process.env.CISMA_BUILD_SHA = '0123456789abcdef';
        process.env.GITHUB_SHA = 'fedcba9876543210';
        const plain = await buildTheme({
            rootDir: tempDir,
            cssEntry: entry,
            mainEntry: null,
            prefsEntry: null,
            outDir,
            preloadPath: null,
            logLevel: 'silent',
        });
        assert.equal(plain.stamp, 'cisma-build 0123456789abcdef');

        process.env.CISMA_BUILD_SHA = 'abcdef1-dirty';
        const dirty = await buildTheme({
            rootDir: tempDir,
            cssEntry: entry,
            mainEntry: null,
            prefsEntry: null,
            outDir,
            preloadPath: null,
            logLevel: 'silent',
        });
        assert.equal(dirty.stamp, 'cisma-build abcdef1-dirty');

        for (const bad of ['not-a-sha', 'abc123', 'abcdef1+dirty', 'abcdef1-clean', 'a'.repeat(41)]) {
            process.env.CISMA_BUILD_SHA = bad;
            process.env.GITHUB_SHA = 'fedcba9876543210';
            await assert.rejects(
                buildTheme({
                    rootDir: tempDir,
                    cssEntry: entry,
                    mainEntry: null,
                    prefsEntry: null,
                    outDir,
                    preloadPath: null,
                    logLevel: 'silent',
                }),
                /CISMA_BUILD_SHA/i,
                `expected rejection for CISMA_BUILD_SHA=${bad}`,
            );
        }
    } finally {
        restoreEnv();
        rmSync(tempDir, { recursive: true, force: true });
    }
});

test('copyThemeFiles() and zipTheme() ship LICENSE and THIRD_PARTY_NOTICES.md and exclude source/map/dot files', () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), 'cisma-pkg-'));
    const themeDir = path.join(tempRoot, 'theme');
    const destDir = path.join(tempRoot, 'unpacked');
    const zipPath = path.join(tempRoot, 'dist/cisma.zip');

    try {
        writeFileSync(path.join(tempRoot, 'LICENSE'), 'MIT License\n');
        writeFileSync(path.join(tempRoot, 'THIRD_PARTY_NOTICES.md'), 'OFL-1.1\n');
        mkdirSync(path.join(themeDir, 'partials'), { recursive: true });
        mkdirSync(path.join(themeDir, 'locales'), { recursive: true });
        mkdirSync(path.join(themeDir, 'assets/css'), { recursive: true });
        mkdirSync(path.join(themeDir, 'assets/built/fonts'), { recursive: true });
        writeFileSync(path.join(themeDir, 'package.json'), JSON.stringify({ name: 'cisma' }));
        writeFileSync(path.join(themeDir, 'default.hbs'), '<html></html>\n');
        writeFileSync(path.join(themeDir, '.env'), 'SECRET=1\n');
        writeFileSync(path.join(themeDir, 'partials/header.hbs'), '<header></header>\n');
        writeFileSync(path.join(themeDir, 'locales/en.json'), '{}\n');
        writeFileSync(path.join(themeDir, 'assets/css/screen.css'), 'body{}\n');
        writeFileSync(path.join(themeDir, 'assets/built/screen.css'), 'body{}\n');
        writeFileSync(path.join(themeDir, 'assets/built/screen.css.map'), '{}\n');
        writeFileSync(path.join(themeDir, 'assets/built/.DS_Store'), 'junk\n');
        writeFileSync(path.join(themeDir, 'assets/built/fonts/test.woff2'), 'woff2');

        copyThemeFiles({ rootDir: tempRoot, themeDir, dest: destDir });
        const copied = readdirSync(destDir, { recursive: true, withFileTypes: true })
            .filter((e) => e.isFile())
            .map((e) => path.relative(destDir, path.join(e.parentPath, e.name)))
            .sort();
        assert.deepEqual(copied, [
            'LICENSE',
            'THIRD_PARTY_NOTICES.md',
            'assets/built/fonts/test.woff2',
            'assets/built/screen.css',
            'default.hbs',
            'locales/en.json',
            'package.json',
            'partials/header.hbs',
        ]);

        const outZip = zipTheme({ rootDir: tempRoot, themeDir, target: zipPath });
        assert.equal(outZip, zipPath);
        const zipEntries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
            .trim()
            .split('\n')
            .filter((e) => !e.endsWith('/'))
            .sort();
        assert.deepEqual(zipEntries, copied);

        rmSync(path.join(tempRoot, 'THIRD_PARTY_NOTICES.md'));
        assert.throws(
            () => copyThemeFiles({ rootDir: tempRoot, themeDir, dest: path.join(tempRoot, 'unpacked2') }),
            /THIRD_PARTY_NOTICES\.md/,
        );
    } finally {
        rmSync(tempRoot, { recursive: true, force: true });
    }
});

test('copyThemeFiles() refuses filesystem root, rootDir, themeDir, ancestors, and themeDir subdirectories without deleting files', () => {
    const tempParent = mkdtempSync(path.join(tmpdir(), 'cisma-safe-dest-'));
    const tempRoot = path.join(tempParent, 'repo');
    const themeDir = path.join(tempRoot, 'theme');
    const partialsDir = path.join(themeDir, 'partials');

    try {
        mkdirSync(partialsDir, { recursive: true });
        writeFileSync(path.join(tempRoot, 'LICENSE'), 'MIT License\n');
        writeFileSync(path.join(tempRoot, 'THIRD_PARTY_NOTICES.md'), 'OFL-1.1\n');
        writeFileSync(path.join(themeDir, 'package.json'), JSON.stringify({ name: 'cisma' }));
        writeFileSync(path.join(partialsDir, 'header.hbs'), '<header></header>\n');

        for (const unsafeDest of [
            path.parse(tempRoot).root,
            tempRoot,
            themeDir,
            tempParent,
            partialsDir,
            path.join(themeDir, 'new-subdir'),
        ]) {
            assert.throws(
                () => copyThemeFiles({ rootDir: tempRoot, themeDir, dest: unsafeDest }),
                /Refusing to replace/,
                `expected refusal for dest=${unsafeDest}`,
            );
        }
        assert.ok(existsSync(path.join(tempRoot, 'LICENSE')));
        assert.ok(existsSync(path.join(themeDir, 'package.json')));
        assert.ok(existsSync(path.join(partialsDir, 'header.hbs')));
    } finally {
        rmSync(tempParent, { recursive: true, force: true });
    }
});

test('build.mjs CLI --install copies allowlisted built theme files in isolation and rejects missing dest', () => {
    const tempWorkspace = mkdtempSync(path.join(tmpdir(), 'cisma-cli-install-'));
    const installDir = path.join(dir, 'cli-install');
    const buildScript = path.join(tempWorkspace, 'scripts/build.mjs');

    try {
        mkdirSync(path.join(tempWorkspace, 'scripts'), { recursive: true });
        cpSync(path.join(repoRoot, 'scripts/build.mjs'), buildScript);
        cpSync(path.join(repoRoot, 'LICENSE'), path.join(tempWorkspace, 'LICENSE'));
        cpSync(path.join(repoRoot, 'THIRD_PARTY_NOTICES.md'), path.join(tempWorkspace, 'THIRD_PARTY_NOTICES.md'));
        cpSync(path.join(repoRoot, 'theme'), path.join(tempWorkspace, 'theme'), {
            recursive: true,
            filter: (src) => {
                const rel = path.relative(path.join(repoRoot, 'theme'), src);
                return rel !== 'assets/built'
                    && !rel.startsWith(`assets/built${path.sep}`)
                    && rel !== 'assets/built.next'
                    && !rel.startsWith(`assets/built.next${path.sep}`)
                    && rel !== 'partials/font-preload.hbs';
            },
        });
        symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tempWorkspace, 'node_modules'), 'dir');

        assert.throws(
            () => execFileSync(process.execPath, [buildScript, '--install'], { cwd: tempWorkspace, stdio: 'pipe' }),
            (err) => err.status === 1 && /--install/.test(String(err.stderr)),
        );

        assert.throws(
            () => execFileSync(process.execPath, [buildScript, '--install', '--zip'], { cwd: tempWorkspace, stdio: 'pipe' }),
            (err) => err.status === 1 && /--install/.test(String(err.stderr)),
        );

        execFileSync(process.execPath, [buildScript, '--install', installDir], {
            cwd: tempWorkspace,
            env: { ...process.env, CISMA_BUILD_SHA: 'abcdef1' },
            stdio: 'pipe',
        });

        const installed = readdirSync(installDir, { recursive: true, withFileTypes: true })
            .filter((e) => e.isFile())
            .map((e) => path.relative(installDir, path.join(e.parentPath, e.name)))
            .sort();
        assert.ok(installed.includes('package.json'));
        assert.ok(installed.includes('LICENSE'));
        assert.ok(installed.includes('THIRD_PARTY_NOTICES.md'));
        assert.ok(installed.includes('assets/built/screen.css'));
        assert.ok(installed.includes('assets/built/main.js'));
        assert.ok(installed.includes('assets/built/prefs.js'));
        assert.ok(installed.includes('partials/font-preload.hbs'));
        assert.deepEqual(installed.filter((f) => f.endsWith('.map')), []);
        assert.deepEqual(installed.filter((f) => f.startsWith('assets/css/') || f.startsWith('assets/js/')), []);
        assert.deepEqual(installed.filter((f) => f.startsWith('node_modules/')), []);
        assert.match(readFileSync(path.join(installDir, 'assets/built/screen.css'), 'utf8'), /^\/\*! cisma-build abcdef1 \*\//);
    } finally {
        rmSync(tempWorkspace, { recursive: true, force: true });
    }
});
