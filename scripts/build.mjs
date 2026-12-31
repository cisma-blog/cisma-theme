// Theme build pipeline.
//   node scripts/build.mjs                 theme/assets/{css,js} → theme/assets/built/
//   node scripts/build.mjs --watch         continuous rebuild with sourcemaps (unminified)
//   node scripts/build.mjs --zip [f]       build + dist/<name>.zip (explicit allowlist, no sourcemaps)
//   node scripts/build.mjs --install <dir> build + copy allowlisted theme files into <dir>
//
// Single bundle per asset type: Ghost's {{asset}} helper only cache-busts (?v=) directly referenced files.
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const CISMA_SHA_RE = /^[0-9a-f]{7,40}(-dirty)?$/i;
const LEGAL_FILES = ['LICENSE', 'THIRD_PARTY_NOTICES.md'];
const DROP_SUBSET_RE = /(?:cyrillic|greek|vietnamese)/i;
const PRELOAD = [
    'source-serif-4-latin-opsz-normal',
    'libre-caslon-display-latin-400-normal',
    'libre-franklin-latin-wght-normal',
];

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
        const dirty = git('status', '--porcelain', '--', 'theme', 'scripts', 'package.json', 'package-lock.json', '.nvmrc');
        return `cisma-build ${sha}${dirty ? '+dirty' : ''}`;
    } catch {
        return `cisma-build ${sha}`;
    }
}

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

function writeFontPreload(metafile, preloadPath, preloadNames = PRELOAD) {
    if (!preloadPath || !preloadNames.length) return;
    const files = Object.keys(metafile.outputs).filter((f) => f.endsWith('.woff2'));
    const links = preloadNames.map((name) => {
        const file = files.find((f) => path.basename(f).startsWith(`${name}-`));
        if (!file) throw new Error(`preload font not found in build outputs: ${name}`);
        const rel = `fonts/${path.basename(file)}`;
        return `<link rel="preload" as="font" type="font/woff2" crossorigin href="{{asset "built/${rel}"}}">`;
    });
    mkdirSync(path.dirname(preloadPath), { recursive: true });
    const tmp = `${preloadPath}.tmp`;
    writeFileSync(tmp, `${links.join('\n')}\n`);
    renameSync(tmp, preloadPath);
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
        swapInto(nextDir, outDir);
        writeFontPreload(results[0].metafile, preloadPath, preloadNames);
        return { stamp, metafile: results[0].metafile, outDir };
    } catch (e) {
        rmSync(nextDir, { recursive: true, force: true });
        throw e;
    }
}

function isPackagedFile(src) {
    const base = path.basename(src);
    return !base.endsWith('.map') && base !== '.DS_Store';
}

function isSameOrAncestor(candidate, target) {
    const rel = path.relative(candidate, target);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function assertSafeInstallDest(targetDir, { rootDir, themeDir }) {
    const resolveReal = (d) => {
        const abs = path.resolve(d);
        return existsSync(abs) ? realpathSync(abs) : abs;
    };
    const resolvedRoot = resolveReal(rootDir);
    const resolvedTheme = resolveReal(themeDir);
    const themePaths = new Set([path.resolve(themeDir), resolvedTheme]);
    const candidates = existsSync(targetDir) ? [targetDir, realpathSync(targetDir)] : [targetDir];
    for (const candidate of candidates) {
        if (path.parse(candidate).root === candidate) {
            throw new Error(`Refusing to replace filesystem root: ${targetDir}`);
        }
        if (isSameOrAncestor(candidate, resolvedRoot) || isSameOrAncestor(candidate, resolvedTheme)) {
            throw new Error(`Refusing to replace unsafe destination directory: ${targetDir}`);
        }
        for (const themePath of themePaths) {
            if (isSameOrAncestor(themePath, candidate)) {
                throw new Error(`Refusing to replace unsafe destination directory: ${targetDir}`);
            }
        }
    }
}

/**
 * Copies the explicit Ghost theme allowlist plus root legal notices into dest.
 * Replaces dest completely; refuses filesystem root, rootDir, themeDir, their ancestors, and subdirectories of themeDir.
 * Shared by zipTheme() and external package builders (e.g. Nix flake derivations).
 */
export function copyThemeFiles({ rootDir = DEFAULT_ROOT, themeDir = path.join(rootDir, 'theme'), dest } = {}) {
    if (!dest) throw new Error('copyThemeFiles requires a destination directory (dest).');
    const targetDir = path.resolve(dest);
    assertSafeInstallDest(targetDir, { rootDir, themeDir });
    const rootHbs = readdirSync(themeDir).filter((f) => f.endsWith('.hbs')).sort();
    const allowlist = ['package.json', ...rootHbs, 'partials', 'assets/built'];
    if (existsSync(path.join(themeDir, 'locales'))) allowlist.push('locales');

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

/** Explicit allowlist zip: packages only Ghost theme files and legal notices (never .env, source CSS/JS, or .map files). */
export function zipTheme({ rootDir = DEFAULT_ROOT, themeDir = path.join(rootDir, 'theme'), target } = {}) {
    const { name } = JSON.parse(readFileSync(path.join(themeDir, 'package.json'), 'utf8'));
    const out = path.resolve(target || path.join(rootDir, 'dist', `${name}.zip`));
    mkdirSync(path.dirname(out), { recursive: true });
    rmSync(out, { force: true });

    const stageDir = mkdtempSync(path.join(tmpdir(), 'cisma-zip-'));
    try {
        const pkgDir = path.join(stageDir, 'pkg');
        copyThemeFiles({ rootDir, themeDir, dest: pkgDir });
        const entries = readdirSync(pkgDir).sort();
        execFileSync('zip', ['-qrX', out, ...entries, '-x', '*.map', '*.DS_Store'], { cwd: pkgDir, stdio: 'inherit' });
    } finally {
        rmSync(stageDir, { recursive: true, force: true });
    }
    return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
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
