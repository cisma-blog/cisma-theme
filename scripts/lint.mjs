// Repository lint checks for file headers, living-document relative links, and English-only surface.
//   node scripts/lint.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/* --- Constants & allowlists --- */
const HEADER_EXTENSIONS = new Set(['.js', '.mjs', '.css', '.hbs']);
const ENGLISH_EXTENSIONS = new Set(['.js', '.mjs', '.css', '.hbs', '.json', '.nix', '.yml', '.yaml']);
const GENERATED_PREFIXES = ['theme/assets/built/', 'theme/assets/built.next/'];
const GENERATED_FILES = new Set(['theme/partials/font-preload.hbs']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'result']);
const SKIP_DOC_PREFIXES = ['docs/adr/'];
const SKIP_DOC_FILES = new Set(['CHANGELOG.md']);
const SKIP_ENGLISH_FILES = new Set(['package-lock.json', 'flake.lock']);
const RUNTIME_I18N_FILES = new Set([
    'theme/assets/js/modules/citation.js',
    'theme/assets/js/modules/footnotes-ui.js',
    'theme/assets/js/modules/post-parser.js',
    'theme/assets/js/modules/header.js',
    'theme/assets/css/components/footnotes.css',
]);
const DETECTOR_FILES = new Set([
    'scripts/lint.mjs',
]);
const FIXTURE_FILES = new Set([
    'scripts/lint.test.mjs',
    'tests/helpers/ghost-hbs.mjs',
    'tests/visual/fixtures.js',
    'tests/unit/citation.test.mjs',
    'tests/unit/post-parser.test.mjs',
    'tests/unit/swup-visit.test.mjs',
    'tests/unit/templates.test.mjs',
    'tests/unit/theme-contract.test.mjs',
]);

const PT_DIACRITIC_RE = /[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/;
const PT_WORD_RE = /\b(nao|sao|estao|tambem|voce|para|como|mais|menos|pela|pelo|pelas|pelos|isso|isto|esse|essa|ainda|mesmo|muito|sempre|nunca|apenas|depois|antes|quando|porque|pagina|titulo|artigo|traducao|configuracao|publicacao|arquivo|arquivos|rodape|cabecalho|botao|secao|leitura|notas|sobre|textos|categoria|autor|traducoes)\b/i;
const FROZEN_ROUTE_PATH_RE = /\/(?:textos|categoria|autor|sobre)\//g;
const EXTERNAL_LINK_RE = /^(?:https?:|mailto:|tel:|data:|#)/i;
const GHOST_LAYOUT_RE = /^\{\{!<\s+[^}]+\}\}$/;
const GHOST_CONTENT_FOR_RE = /^\{\{#contentFor\s+[^}]+\}\}.*\{\{\/contentFor\}\}$/;

function toPosix(filePath) {
    return filePath.split(path.sep).join('/');
}

function isGenerated(rel) {
    return GENERATED_FILES.has(rel) || GENERATED_PREFIXES.some((prefix) => rel.startsWith(prefix));
}

function isLivingDoc(rel) {
    if (!rel.endsWith('.md')) return false;
    if (SKIP_DOC_FILES.has(rel)) return false;
    if (SKIP_DOC_PREFIXES.some((prefix) => rel.startsWith(prefix))) return false;
    return rel.indexOf('/') === -1 || rel.startsWith('docs/');
}

function isEnglishAllowlisted(rel) {
    if (SKIP_ENGLISH_FILES.has(rel)) return true;
    if (/^theme\/locales\/pt(?:-[A-Za-z]+)?\.json$/.test(rel)) return true;
    if (RUNTIME_I18N_FILES.has(rel)) return true;
    if (DETECTOR_FILES.has(rel)) return true;
    if (FIXTURE_FILES.has(rel)) return true;
    if (rel.startsWith('tests/component/')) return true;
    return false;
}

/* --- File header check --- */
/** Verify that a source file opens with an explanatory header comment. Returns null when skipped. */
export function checkFileHeader(filePath, content) {
    const rel = toPosix(filePath);
    const ext = path.extname(rel);
    if (!HEADER_EXTENSIONS.has(ext) || isGenerated(rel)) return null;

    const lines = String(content ?? '').split(/\r?\n/);
    const first = (lines[0] ?? '').trim();
    const second = (lines[1] ?? '').trim();

    if (ext === '.js' || ext === '.mjs') {
        const idx = first.startsWith('#!') ? 1 : 0;
        const target = (lines[idx] ?? '').trim();
        if (target.startsWith('//') || target.startsWith('/*')) return { ok: true };
        return { ok: false, reason: `${rel}: missing opening header comment (expected // or /* on line ${idx + 1})` };
    }

    if (ext === '.css') {
        if (first.startsWith('/*')) return { ok: true };
        return { ok: false, reason: `${rel}: missing opening header comment (expected /* on line 1)` };
    }

    if (first.startsWith('{{!--')) return { ok: true };
    if (first === '<!DOCTYPE html>' && second.startsWith('{{!--')) return { ok: true };
    if (GHOST_LAYOUT_RE.test(first)) {
        let idx = 1;
        if (GHOST_CONTENT_FOR_RE.test((lines[idx] ?? '').trim())) idx += 1;
        while (idx < lines.length && (lines[idx] ?? '').trim() === '') idx += 1;
        if ((lines[idx] ?? '').trim().startsWith('{{!--')) return { ok: true };
    }

    return { ok: false, reason: `${rel}: missing opening header comment (expected {{!--)` };
}

/* --- Living-doc link check --- */
function stripCodeFromMarkdown(markdown) {
    return String(markdown ?? '')
        .replace(/^(`{3,}|~{3,}).*[\r\n][\s\S]*?^\1[ \t]*$/gm, '')
        .replace(/`[^`\r\n]*`/g, '');
}

/** Verify that relative Markdown links in a living document resolve to existing files. */
export function checkMarkdownLinks(filePath, content, { rootDir, exists = existsSync } = {}) {
    const rel = toPosix(filePath);
    const stripped = stripCodeFromMarkdown(content);
    const baseDir = path.dirname(path.resolve(rootDir, rel));
    const errors = [];

    for (const match of stripped.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
        const raw = match[1].trim();
        const unwrapped = raw.startsWith('<') && raw.includes('>')
            ? raw.slice(1, raw.indexOf('>')).trim()
            : raw.split(/\s+/)[0];
        if (!unwrapped || EXTERNAL_LINK_RE.test(unwrapped)) continue;

        const target = unwrapped.split('#')[0].split('?')[0];
        if (!target) continue;

        let decoded;
        try {
            decoded = decodeURIComponent(target);
        } catch {
            decoded = target;
        }
        const resolved = path.resolve(baseDir, decoded);
        if (!exists(resolved)) {
            errors.push(`${rel}: broken relative link "${unwrapped}"`);
        }
    }
    return errors;
}

/* --- English-only developer surface check --- */
/** Flag Portuguese diacritics or prose words outside explicit locale, runtime i18n, and fixture allowlists. */
export function checkEnglishSurface(filePath, content) {
    const rel = toPosix(filePath);
    const ext = path.extname(rel);
    if (!ENGLISH_EXTENSIONS.has(ext) || isGenerated(rel) || isEnglishAllowlisted(rel)) return [];

    const errors = [];
    const lines = String(content ?? '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const scrubbed = lines[i].replace(FROZEN_ROUTE_PATH_RE, '/');
        const diacritic = scrubbed.match(PT_DIACRITIC_RE);
        const word = scrubbed.match(PT_WORD_RE);
        if (diacritic || word) {
            const token = diacritic ? diacritic[0] : word[0];
            errors.push(`${rel}:${i + 1}: non-English text detected ("${token}")`);
        }
    }
    return errors;
}

/* --- Repository runner --- */
function walkFiles(rootDir, currentDir = rootDir, out = []) {
    for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(currentDir, entry.name);
        if (entry.isDirectory()) walkFiles(rootDir, full, out);
        else if (entry.isFile()) out.push(toPosix(path.relative(rootDir, full)));
    }
    return out;
}

function listRepoFiles(rootDir) {
    try {
        const out = execFileSync('git', ['ls-files'], {
            cwd: rootDir,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        if (out) return out.split('\n').filter((rel) => existsSync(path.join(rootDir, rel)));
    } catch {
        // Fall back to filesystem traversal in Nix sandboxes or non-git directories.
    }
    return walkFiles(rootDir).sort();
}

/** Run all repository lint checks against rootDir and return { filesChecked, errors }. */
export function lintRepo({ rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), files } = {}) {
    const targets = files ?? listRepoFiles(rootDir);
    const errors = [];
    let filesChecked = 0;

    for (const rawRel of targets) {
        const rel = toPosix(rawRel);
        if (isGenerated(rel)) continue;
        const full = path.join(rootDir, rel);
        if (!existsSync(full)) continue;

        const ext = path.extname(rel);
        const checkHeader = HEADER_EXTENSIONS.has(ext);
        const checkLinks = isLivingDoc(rel);
        const checkEnglish = ENGLISH_EXTENSIONS.has(ext);
        if (!checkHeader && !checkLinks && !checkEnglish) continue;

        const content = readFileSync(full, 'utf8');
        filesChecked += 1;

        if (checkHeader) {
            const res = checkFileHeader(rel, content);
            if (res && !res.ok) errors.push(res.reason);
        }
        if (checkLinks) {
            errors.push(...checkMarkdownLinks(rel, content, { rootDir }));
        }
        if (checkEnglish) {
            errors.push(...checkEnglishSurface(rel, content));
        }
    }

    return { filesChecked, errors };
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
    const { filesChecked, errors } = lintRepo();
    if (errors.length) {
        for (const error of errors) console.error(error);
        console.error(`\nLint failed with ${errors.length} error(s) across ${filesChecked} file(s).`);
        process.exit(1);
    }
    console.log(`Lint passed (${filesChecked} file(s) checked).`);
}
