// Build do tema.
//   node scripts/build.mjs            theme/assets/{css,js} → theme/assets/built/
//   node scripts/build.mjs --watch    idem, contínuo (sem minificar)
//   node scripts/build.mjs --zip [f]  build + dist/<nome>.zip (só templates e assets/built)
//
// Um bundle único por tipo: o {{asset}} do Ghost só versiona (?v=) o que o template
// referencia, então @import/import soltos ficariam presos no cache de 1 ano.
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const theme = path.join(root, 'theme');
const outdir = path.join(theme, 'assets/built');
// O build completo vai para cá e só entra em outdir no fim (swapInto): página carregada no meio
// do build continua achando o CSS e as fontes da versão anterior.
const nextdir = path.join(theme, 'assets/built.next');
const args = process.argv.slice(2);
const watch = args.includes('--watch');
const zipIndex = args.indexOf('--zip');

// Carimbo lido por `cisma theme check` para saber qual commit está no ar.
function buildStamp() {
    const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
    try {
        const sha = process.env.GITHUB_SHA || git('rev-parse', 'HEAD');
        const dirty = git('status', '--porcelain', '--', 'theme', 'scripts', 'package.json', 'package-lock.json');
        return `cisma-build ${sha}${dirty ? '+dirty' : ''}`;
    } catch {
        return 'cisma-build unknown';
    }
}

const common = {
    bundle: true,
    minify: !watch,
    sourcemap: true,
    logLevel: 'info',
    target: ['es2020', 'chrome100', 'firefox100', 'safari15'],
    loader: { '.woff2': 'file', '.woff': 'file' },
    assetNames: 'fonts/[name]-[hash]', // hash no nome: cache de 1 ano é seguro
};
export const cssOptions = { ...common, metafile: true };

function builds(dir) {
    const stamp = buildStamp();
    const banner = { banner: { css: `/*! ${stamp} */`, js: `/*! ${stamp} */` } };
    return [
        { ...cssOptions, ...banner, entryPoints: [path.join(theme, 'assets/css/screen.css')], outfile: path.join(dir, 'screen.css') },
        { ...common, ...banner, entryPoints: [path.join(theme, 'assets/js/main.js')], outfile: path.join(dir, 'main.js'), format: 'iife' },
        // mínimo e bloqueante no <head>: aplica tema e tamanho do texto antes da primeira pintura
        { ...common, ...banner, entryPoints: [path.join(theme, 'assets/js/prefs.js')], outfile: path.join(dir, 'prefs.js'), format: 'iife' },
    ];
}

/** esbuild.build que também reprova com aviso: uma chave sobrando no CSS descarta regras sem erro. */
export async function compile(options) {
    const result = await esbuild.build(options);
    if (result.warnings.length) {
        const text = result.warnings.map((w) => `${w.location?.file ?? ''}:${w.location?.line ?? ''} ${w.text}`).join('\n');
        throw new Error(`build reprovado por ${result.warnings.length} aviso(s) do esbuild:\n${text}`);
    }
    return result;
}

/** Move o build de `from` para `to` arquivo a arquivo (rename é atômico) e apaga o que sobrou do anterior.
 *  As subpastas (fontes) vão antes dos arquivos soltos, então o CSS novo nunca aponta para fonte ausente. */
export function swapInto(from, to) {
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

// Preload só das fontes do primeiro texto visível (corpo e título); o nome vem do
// metafile porque o hash muda a cada versão da fonte.
const PRELOAD = ['source-serif-4-latin-opsz-normal', 'libre-caslon-display-latin-400-normal'];
function writeFontPreload(metafile, dir = outdir) {
    const files = Object.keys(metafile.outputs).filter((f) => f.endsWith('.woff2'));
    const links = PRELOAD.map((name) => {
        const file = files.find((f) => path.basename(f).startsWith(`${name}-`));
        if (!file) throw new Error(`fonte para preload não encontrada no build: ${name}`);
        const href = path.relative(dir, path.resolve(root, file)).split(path.sep).join('/');
        return `<link rel="preload" as="font" type="font/woff2" crossorigin href="{{asset "built/${href}"}}">`;
    });
    writeFileSync(path.join(theme, 'partials/font-preload.hbs'), `${links.join('\n')}\n`);
}

function zipTheme(target) {
    const { name } = JSON.parse(readFileSync(path.join(theme, 'package.json'), 'utf8'));
    const out = path.resolve(target || path.join(root, 'dist', `${name}.zip`));
    mkdirSync(path.dirname(out), { recursive: true });
    rmSync(out, { force: true });
    const exclude = ['*.DS_Store', 'node_modules/*', '*.zip', 'assets/css/*', 'assets/js/*', 'assets/built.next/*'];
    execFileSync('zip', ['-qr', out, '.', ...exclude.flatMap((p) => ['-x', p])], { cwd: theme, stdio: 'inherit' });
    console.log(`📦 ${path.relative(process.cwd(), out)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    if (watch) {
        // o watch recompila e reescreve o partial a cada mudança no CSS
        const preloadPlugin = { name: 'font-preload', setup: (b) => b.onEnd((r) => r.metafile && writeFontPreload(r.metafile)) };
        for (const b of builds(outdir)) await (await esbuild.context(b.metafile ? { ...b, plugins: [preloadPlugin] } : b)).watch();
        console.log('👀 Observando theme/assets/{css,js} (Ctrl+C para sair)');
    } else {
        rmSync(nextdir, { recursive: true, force: true });
        try {
            const results = await Promise.all(builds(nextdir).map(compile));
            writeFontPreload(results[0].metafile, nextdir);
            swapInto(nextdir, outdir);
        } catch (e) {
            rmSync(nextdir, { recursive: true, force: true });
            console.error(e.message);
            process.exit(1);
        }
        if (zipIndex !== -1) zipTheme(args[zipIndex + 1]?.startsWith('--') ? undefined : args[zipIndex + 1]);
    }
}
