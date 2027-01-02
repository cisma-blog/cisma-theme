// Repository test runner backing `nix run .#test`.
//   node scripts/test-runner.mjs          runs checks affected by git diff (fallback: full offline suite)
//   node scripts/test-runner.mjs --all    runs full offline suite plus Playwright suites when Chromium is cached
//   node scripts/test-runner.mjs --list   prints planned steps without executing them
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/* --- Step catalog --- */
const STEPS = [
    { id: 'lint', script: 'lint', browser: false },
    { id: 'test:unit', script: 'test:unit', browser: false },
    { id: 'test:contrast', script: 'test:contrast', browser: false },
    { id: 'build', script: 'build', browser: false },
    { id: 'test:theme', script: 'test:theme', browser: false },
    { id: 'zip', script: 'zip', browser: false },
    { id: 'test:zip', script: 'test:zip', browser: false },
    { id: 'test:component', script: 'test:component', browser: true },
    { id: 'test:visual', script: 'test:visual', browser: true },
];

const OFFLINE_IDS = STEPS.filter((s) => !s.browser).map((s) => s.id);
const ALL_IDS = STEPS.map((s) => s.id);

/* --- Chromium & git discovery --- */
function hasCachedChromium(rootDir) {
    try {
        const req = createRequire(path.join(rootDir, 'package.json'));
        const { chromium } = req('@playwright/test');
        const execPath = chromium.executablePath();
        return Boolean(execPath && existsSync(execPath));
    } catch {
        return false;
    }
}

function gitLines(rootDir, args) {
    const out = execFileSync('git', args, {
        cwd: rootDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out ? out.split('\n').filter(Boolean) : [];
}

function detectChangedFiles(rootDir) {
    const files = new Set();
    let hasBase = false;

    for (const ref of ['origin/main', 'main']) {
        try {
            const base = gitLines(rootDir, ['merge-base', 'HEAD', ref])[0];
            if (base) {
                for (const file of gitLines(rootDir, ['diff', '--name-only', `${base}...HEAD`])) {
                    files.add(file);
                }
                hasBase = true;
                break;
            }
        } catch {
            // Try the next candidate base ref.
        }
    }

    try {
        for (const file of gitLines(rootDir, ['diff', '--name-only'])) files.add(file);
        for (const file of gitLines(rootDir, ['diff', '--name-only', '--cached'])) files.add(file);
        for (const file of gitLines(rootDir, ['ls-files', '--others', '--exclude-standard'])) files.add(file);
        if (files.size > 0) hasBase = true;
    } catch {
        return null;
    }

    if (!hasBase && files.size === 0) return null;
    return [...files];
}

function isDocOnly(file) {
    return file.endsWith('.md')
        || file.startsWith('docs/')
        || file === 'routes.example.yaml'
        || file === 'LICENSE'
        || file === 'THIRD_PARTY_NOTICES.md';
}

function selectStepIds({ all, changedFiles }) {
    if (all) return ALL_IDS;
    if (!changedFiles || changedFiles.length === 0) return OFFLINE_IDS;

    const selected = new Set(['lint']);
    const triggersFull = changedFiles.some((f) => (
        f === 'package.json'
        || f === 'package-lock.json'
        || f === 'flake.nix'
        || f === 'flake.lock'
        || f === '.npmrc'
        || f === '.nvmrc'
        || f.startsWith('.github/')
        || f === 'scripts/test-runner.mjs'
        || f === 'scripts/build.mjs'
    ));
    if (triggersFull) return ALL_IDS;

    for (const file of changedFiles) {
        if (isDocOnly(file)) continue;
        if (file === 'scripts/lint.mjs' || file === 'scripts/lint.test.mjs') {
            selected.add('test:unit');
            continue;
        }
        if (file === 'scripts/contrast.mjs' || file === 'scripts/contrast.test.mjs') {
            selected.add('test:unit');
            selected.add('test:contrast');
            continue;
        }
        if (file === 'scripts/build.test.mjs' || file.startsWith('tests/unit/')) {
            selected.add('test:unit');
            continue;
        }
        if (file.startsWith('tests/helpers/')) {
            for (const id of ALL_IDS) selected.add(id);
            continue;
        }
        if (file.startsWith('tests/component/') || file === 'playwright.component.config.js') {
            selected.add('build');
            selected.add('test:component');
            continue;
        }
        if (file.startsWith('tests/visual/') || file === 'playwright.visual.config.js') {
            selected.add('build');
            selected.add('test:visual');
            continue;
        }
        if (file.startsWith('theme/')) {
            for (const id of ALL_IDS) selected.add(id);
            continue;
        }
        for (const id of OFFLINE_IDS) selected.add(id);
    }

    return STEPS.map((s) => s.id).filter((id) => selected.has(id));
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
    const listOnly = args.includes('--list');
    const all = args.includes('--all');
    const rootDir = process.cwd();

    if (!existsSync(path.join(rootDir, 'package.json'))) {
        console.error('Run this command from the repository root (package.json not found).');
        process.exit(1);
    }

    const changedFiles = all ? null : detectChangedFiles(rootDir);
    const stepIds = selectStepIds({ all, changedFiles });
    const chromiumReady = hasCachedChromium(rootDir);
    const plan = STEPS.filter((s) => stepIds.includes(s.id));

    if (listOnly) {
        for (const step of plan) {
            const suffix = step.browser && !chromiumReady
                ? ' [skip: Playwright Chromium cache not found]'
                : '';
            console.log(`${step.id} (npm run ${step.script})${suffix}`);
        }
        process.exit(0);
    }

    if (!existsSync(path.join(rootDir, 'node_modules'))) {
        console.error('Missing node_modules; run npm ci --ignore-scripts first.');
        process.exit(1);
    }

    const skippedBrowser = [];
    for (const step of plan) {
        if (step.browser && !chromiumReady) {
            skippedBrowser.push(step.id);
            continue;
        }
        console.log(`\n==> ${step.id}`);
        const res = spawnSync('npm', ['run', step.script], { cwd: rootDir, stdio: 'inherit' });
        if (res.status !== 0) process.exit(res.status ?? 1);
    }

    if (skippedBrowser.length) {
        console.log(
            `\nSkipped ${skippedBrowser.join(', ')} (Playwright Chromium cache not found; run: npx --no-install playwright install chromium).`,
        );
    }
}
