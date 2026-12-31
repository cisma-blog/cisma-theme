// Theme build pipeline.
//   node scripts/build.mjs                 theme/assets/{css,js} → theme/assets/built/
//   node scripts/build.mjs --watch         continuous rebuild with sourcemaps (unminified)
//   node scripts/build.mjs --zip [f]       build + dist/<name>.zip (explicit allowlist, no sourcemaps)
//   node scripts/build.mjs --install <dir> build + copy allowlisted theme files into <dir>
//
// Single bundle per asset type: Ghost's {{asset}} helper only cache-busts (?v=) directly referenced files.
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/* --- Constants & worktree state --- */
const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const CISMA_SHA_RE = /^[0-9a-f]{7,40}(-dirty)?$/i;
const THEME_NAME_RE = /^[a-z0-9][a-z0-9._-]*$/i;
const MIN_ZIP_EPOCH = 315532800; // 1980-01-01T00:00:00Z (DOS timestamp floor for ZIP entries)
const DIRTY_PATHS = [
    'theme',
    'scripts',
    'package.json',
    'package-lock.json',
    '.nvmrc',
    '.npmrc',
    'flake.nix',
    'flake.lock',
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
];
const LEGAL_FILES = ['LICENSE', 'THIRD_PARTY_NOTICES.md'];
const DROP_SUBSET_RE = /(?:cyrillic|greek|vietnamese)/i;
const PRELOAD = [
    'source-serif-4-latin-opsz-normal',
    'libre-caslon-display-latin-400-normal',
    'libre-franklin-latin-wght-normal',
];

function isDirtyWorktree(git) {
    return Boolean(git('status', '--porcelain', '--', ...DIRTY_PATHS));
}

// Build stamp embedded in built assets to verify the deployed commit.
function buildStamp(rootDir) {
    const ci = process.env.CI?.trim().toLowerCase();
    const isCI = Boolean(ci && ci !== 'false' && ci !== '0');
    const git = (...a) => execFileSync('git', a, { cwd: rootDir, encoding: 'utf8' }).trim();
    const cismaSha = process.env.CISMA_BUILD_SHA?.trim();
    if (cismaSha) {
        if (!CISMA_SHA_RE.test(cismaSha)) {
            throw new Error('Invalid CISMA_BUILD_SHA: expected a 7-40 character hex commit SHA (optionally suffixed with -dirty).');
        }
        return `cisma-build ${cismaSha}`;
    }
    const envSha = process.env.GITHUB_SHA?.trim();
    if (envSha && !SHA_RE.test(envSha)) {
        throw new Error('Invalid GITHUB_SHA: expected a 7-40 character hex commit SHA.');
    }
    let sha = envSha || '';
    if (!sha) {
        try {
            const head = git('rev-parse', 'HEAD');
            if (SHA_RE.test(head)) sha = head;
        } catch {
            // Handled below based on CI mode.
        }
    }
    if (!sha) {
        if (isCI) {
            throw new Error('Cannot resolve build commit SHA in CI: set a valid GITHUB_SHA or run inside a git checkout.');
        }
        return 'cisma-build unknown';
    }
    try {
        return `cisma-build ${sha}${isDirtyWorktree(git) ? '+dirty' : ''}`;
    } catch {
        return `cisma-build ${sha}`;
    }
}

/* --- Build pipeline --- */
/** Strips non-Latin @font-face subsets (cyrillic/greek/vietnamese) and legacy .woff URLs from @fontsource CSS. */
function latinOnlyFontsPlugin() {
    return {
        name: 'latin-only-fonts',
        setup(build) {
            build.onLoad({ filter: /node_modules\/@fontsource[^/]*\/.*\.css$/ }, (args) => {
                const raw = readFileSync(args.path, 'utf8');
                const filtered = raw
                    .replace(/\/\*[^*]*\*\/\s*@font-face\s*\{[^}]*\}/g, (block) => (DROP_SUBSET_RE.test(block) ? '' : block))
                    .replace(/@font-face\s*\{[^}]*\}/g, (block) => (DROP_SUBSET_RE.test(block) ? '' : block))
                    .replace(/,\s*url\([^)]*\.woff['"]?\)\s*format\(['"]woff['"]\)/g, '');
                return { contents: filtered, loader: 'css', resolveDir: path.dirname(args.path) };
            });
        },
    };
}

function createBuildConfigs({ themeDir, outDir, minify, sourcemap, logLevel, stamp, cssEntry, mainEntry, prefsEntry }) {
    const common = {
        bundle: true,
        minify,
        sourcemap,
        logLevel,
        target: ['es2020', 'chrome110', 'firefox121', 'safari16.4'],
        loader: { '.woff2': 'file', '.woff': 'file' },
        assetNames: 'fonts/[name]-[hash]',
    };
    const banner = { banner: { css: `/*! ${stamp} */`, js: `/*! ${stamp} */` } };
    const configs = [
        {
            ...common,
            ...banner,
            metafile: true,
            plugins: [latinOnlyFontsPlugin()],
            entryPoints: [cssEntry || path.join(themeDir, 'assets/css/screen.css')],
            outfile: path.join(outDir, 'screen.css'),
        },
    ];
    if (mainEntry !== null) {
        configs.push({
            ...common,
            ...banner,
            entryPoints: [mainEntry || path.join(themeDir, 'assets/js/main.js')],
            outfile: path.join(outDir, 'main.js'),
            format: 'iife',
        });
    }
    if (prefsEntry !== null) {
        configs.push({
            ...common,
            ...banner,
            entryPoints: [prefsEntry || path.join(themeDir, 'assets/js/prefs.js')],
            outfile: path.join(outDir, 'prefs.js'),
            format: 'iife',
        });
    }
    return configs;
}

async function compile(options) {
    const result = await esbuild.build(options);
    if (result.warnings.length) {
        const text = result.warnings.map((w) => `${w.location?.file ?? ''}:${w.location?.line ?? ''} ${w.text}`).join('\n');
        throw new Error(`build failed with ${result.warnings.length} esbuild warning(s):\n${text}`);
    }
    return result;
}

function swapInto(from, to) {
    const moved = new Set();
    const walk = (rel) => {
        const entries = readdirSync(path.join(from, rel), { withFileTypes: true })
            .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()));
        mkdirSync(path.join(to, rel), { recursive: true });
        for (const e of entries) {
            const r = path.join(rel, e.name);
            if (e.isDirectory()) walk(r);
            else { renameSync(path.join(from, r), path.join(to, r)); moved.add(r); }
        }
    };
    walk('');
    for (const e of readdirSync(to, { recursive: true, withFileTypes: true })) {
        const r = path.relative(to, path.join(e.parentPath, e.name));
        if (e.isFile() && !moved.has(r)) rmSync(path.join(to, r));
    }
    rmSync(from, { recursive: true, force: true });
}

function writeAtomic(filePath, content) {
    mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    writeFileSync(tmp, content);
    renameSync(tmp, filePath);
}

function renderFontPreload(metafile, preloadNames = PRELOAD) {
    const files = Object.keys(metafile.outputs).filter((f) => f.endsWith('.woff2'));
    const links = preloadNames.map((name) => {
        const file = files.find((f) => path.basename(f).startsWith(`${name}-`));
        if (!file) throw new Error(`preload font not found in build outputs: ${name}`);
        const rel = `fonts/${path.basename(file)}`;
        return `<link rel="preload" as="font" type="font/woff2" crossorigin href="{{asset "built/${rel}"}}">`;
    });
    return `${links.join('\n')}\n`;
}

function writeFontPreload(metafile, preloadPath, preloadNames = PRELOAD) {
    if (!preloadPath || !preloadNames.length) return;
    writeAtomic(preloadPath, renderFontPreload(metafile, preloadNames));
}

/**
 * Deep build pipeline entry point.
 * Enforces: compile(nextDir) → swapInto(nextDir, outDir) → atomic writeFontPreload.
 */
export async function buildTheme({
    rootDir = DEFAULT_ROOT,
    themeDir = path.join(rootDir, 'theme'),
    outDir = path.join(themeDir, 'assets/built'),
    nextDir = `${outDir}.next`,
    preloadPath = path.join(themeDir, 'partials/font-preload.hbs'),
    preloadNames = PRELOAD,
    minify = true,
    sourcemap = false,
    logLevel = 'info',
    cssEntry,
    mainEntry,
    prefsEntry,
} = {}) {
    const stamp = buildStamp(rootDir);
    const configs = createBuildConfigs({
        themeDir,
        outDir: nextDir,
        minify,
        sourcemap,
        logLevel,
        stamp,
        cssEntry,
        mainEntry,
        prefsEntry,
    });
    rmSync(nextDir, { recursive: true, force: true });
    try {
        const results = await Promise.all(configs.map(compile));
        const preloadHtml = preloadPath && preloadNames.length
            ? renderFontPreload(results[0].metafile, preloadNames)
            : null;
        swapInto(nextDir, outDir);
        if (preloadHtml !== null) writeAtomic(preloadPath, preloadHtml);
        return { stamp, metafile: results[0].metafile, outDir };
    } catch (e) {
        rmSync(nextDir, { recursive: true, force: true });
        throw e;
    }
}

/* --- Packaging & ZIP --- */
function isPackagedFile(src) {
    const base = path.basename(src);
    return !base.endsWith('.map') && base !== '.DS_Store';
}

function isSameOrAncestor(parent, child) {
    const rel = path.relative(parent, child);
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function resolveReal(dir) {
    const abs = path.resolve(dir);
    if (existsSync(abs)) return realpathSync(abs);
    const parent = path.dirname(abs);
    if (parent === abs) return abs;
    return path.join(resolveReal(parent), path.basename(abs));
}

function assertSafeInstallDest(targetDir, { rootDir, themeDir }) {
    const rootPaths = new Set([path.resolve(rootDir), resolveReal(rootDir)]);
    const themePaths = new Set([path.resolve(themeDir), resolveReal(themeDir)]);
    const candidates = new Set([path.resolve(targetDir), resolveReal(targetDir)]);
    for (const candidate of candidates) {
        if (path.parse(candidate).root === candidate) {
            throw new Error(`Refusing to replace filesystem root: ${targetDir}`);
        }
        for (const protectedPath of [...rootPaths, ...themePaths]) {
            if (isSameOrAncestor(candidate, protectedPath) || isSameOrAncestor(protectedPath, candidate)) {
                throw new Error(`Refusing to replace unsafe destination directory: ${targetDir}`);
            }
        }
    }
}

/**
 * Copies the explicit Ghost theme allowlist plus root legal notices into dest.
 * Replaces dest completely; refuses filesystem root, rootDir, anything inside rootDir, and ancestors of rootDir or themeDir.
 * Shared by zipTheme() and external package builders (e.g. Nix flake derivations).
 */
export function copyThemeFiles({ rootDir = DEFAULT_ROOT, themeDir = path.join(rootDir, 'theme'), dest } = {}) {
    if (!dest) throw new Error('copyThemeFiles requires a destination directory (dest).');
    const targetDir = path.resolve(dest);
    assertSafeInstallDest(targetDir, { rootDir, themeDir });
    const rootHbs = readdirSync(themeDir).filter((f) => f.endsWith('.hbs')).sort();
    const allowlist = ['package.json', ...rootHbs, 'partials', 'assets/built'];
    if (existsSync(path.join(themeDir, 'locales'))) allowlist.push('locales');

    for (const rel of allowlist) {
        const src = path.join(themeDir, rel);
        if (!existsSync(src)) {
            throw new Error(`Missing required theme entry for packaging: ${rel} (${src})`);
        }
    }
    for (const file of LEGAL_FILES) {
        const src = path.join(rootDir, file);
        if (!existsSync(src)) {
            throw new Error(`Missing required legal notice file for packaging: ${file} (${src})`);
        }
    }

    rmSync(targetDir, { recursive: true, force: true });
    mkdirSync(targetDir, { recursive: true });

    for (const rel of allowlist) {
        const src = path.join(themeDir, rel);
        const out = path.join(targetDir, rel);
        mkdirSync(path.dirname(out), { recursive: true });
        cpSync(src, out, { recursive: true, filter: isPackagedFile });
    }
    for (const file of LEGAL_FILES) {
        cpSync(path.join(rootDir, file), path.join(targetDir, file));
    }
    return targetDir;
}

function resolveSourceDateEpoch(rootDir) {
    const raw = process.env.SOURCE_DATE_EPOCH?.trim();
    if (raw) {
        if (!/^\d+$/.test(raw)) {
            throw new Error(`Invalid SOURCE_DATE_EPOCH: expected a non-negative integer timestamp, got "${raw}".`);
        }
        return Math.max(MIN_ZIP_EPOCH, Number(raw));
    }
    try {
        const headEpoch = execFileSync('git', ['log', '-1', '--format=%ct'], {
            cwd: rootDir,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        if (/^\d+$/.test(headEpoch)) return Math.max(MIN_ZIP_EPOCH, Number(headEpoch));
    } catch {
        // Fall back to DOS epoch when git history is unavailable.
    }
    return MIN_ZIP_EPOCH;
}

function normalizeTimestamps(dir, epoch) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) normalizeTimestamps(full, epoch);
        utimesSync(full, epoch, epoch);
    }
    utimesSync(dir, epoch, epoch);
}

function collectSortedFiles(root) {
    const files = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.isFile() && isPackagedFile(full)) {
                files.push(path.relative(root, full).split(path.sep).join('/'));
            }
        }
    };
    walk(root);
    return files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Explicit allowlist zip: packages only Ghost theme files and legal notices (never .env, source CSS/JS, or .map files). */
export function zipTheme({ rootDir = DEFAULT_ROOT, themeDir = path.join(rootDir, 'theme'), target } = {}) {
    const { name } = JSON.parse(readFileSync(path.join(themeDir, 'package.json'), 'utf8'));
    if (typeof name !== 'string' || !THEME_NAME_RE.test(name)) {
        throw new Error(`Invalid theme package name in package.json: ${String(name)}`);
    }
    const out = path.resolve(target || path.join(rootDir, 'dist', `${name}.zip`));
    const epoch = resolveSourceDateEpoch(rootDir);

    const stageDir = mkdtempSync(path.join(tmpdir(), 'cisma-zip-'));
    try {
        const pkgDir = path.join(stageDir, 'pkg');
        const stagedZip = path.join(stageDir, 'theme.zip');
        copyThemeFiles({ rootDir, themeDir, dest: pkgDir });
        normalizeTimestamps(pkgDir, epoch);
        const sortedFiles = collectSortedFiles(pkgDir);
        execFileSync('zip', ['-qX', '-@', stagedZip], {
            cwd: pkgDir,
            input: `${sortedFiles.join('\n')}\n`,
            env: { ...process.env, TZ: 'UTC' },
            stdio: ['pipe', 'inherit', 'inherit'],
        });
        mkdirSync(path.dirname(out), { recursive: true });
        const tmpOut = path.join(path.dirname(out), `.${path.basename(out)}.${process.pid}.tmp`);
        try {
            copyFileSync(stagedZip, tmpOut);
            renameSync(tmpOut, out);
        } catch (err) {
            rmSync(tmpOut, { force: true });
            throw err;
        }
    } finally {
        rmSync(stageDir, { recursive: true, force: true });
    }
    return out;
}

/* --- CLI entrypoint --- */
function isMainModule() {
    if (!process.argv[1]) return false;
    try {
        return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
    } catch {
        return false;
    }
}

if (isMainModule()) {
    const args = process.argv.slice(2);
    const watch = args.includes('--watch');
    const zipIndex = args.indexOf('--zip');
    const installIndex = args.indexOf('--install');
    const installTarget = installIndex !== -1 ? args[installIndex + 1] : undefined;
    const themeDir = path.join(DEFAULT_ROOT, 'theme');
    const outDir = path.join(themeDir, 'assets/built');
    const preloadPath = path.join(themeDir, 'partials/font-preload.hbs');

    if (installIndex !== -1 && (!installTarget || installTarget.startsWith('--'))) {
        console.error('Missing destination directory for --install <dir>.');
        process.exit(1);
    }

    if (watch) {
        const stamp = buildStamp(DEFAULT_ROOT);
        const configs = createBuildConfigs({ themeDir, outDir, minify: false, sourcemap: true, logLevel: 'info', stamp });
        const preloadPlugin = {
            name: 'font-preload',
            setup: (b) => b.onEnd((r) => {
                if (r.metafile && !r.errors.length) writeFontPreload(r.metafile, preloadPath);
            }),
        };
        const contexts = await Promise.all(
            configs.map((b) => esbuild.context(b.metafile ? { ...b, plugins: [...(b.plugins ?? []), preloadPlugin] } : b)),
        );
        await Promise.all(contexts.map((c) => c.watch()));
        const shutdown = async () => {
            await Promise.all(contexts.map((c) => c.dispose()));
            process.exit(0);
        };
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
        console.log('Watching theme/assets/{css,js} (Ctrl+C to stop)');
    } else {
        try {
            await buildTheme();
        } catch (e) {
            console.error(e.message);
            process.exit(1);
        }
        if (zipIndex !== -1) {
            const target = args[zipIndex + 1]?.startsWith('--') ? undefined : args[zipIndex + 1];
            const out = zipTheme({ target });
            console.log(`📦 ${path.relative(process.cwd(), out)}`);
        }
        if (installIndex !== -1) {
            const out = copyThemeFiles({ dest: installTarget });
            console.log(`📁 ${path.relative(process.cwd(), out) || out}`);
        }
    }
}
