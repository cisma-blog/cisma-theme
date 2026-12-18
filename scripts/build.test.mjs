// Testes do build: aviso do esbuild é erro, e a troca de theme/assets/built não deixa arquivo faltando.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compile, cssOptions, swapInto } from './build.mjs';

const dir = mkdtempSync(path.join(tmpdir(), 'cisma-build-test-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

test('CSS com chave sobrando reprova o build', async () => {
    const entry = path.join(dir, 'broken.css');
    writeFileSync(entry, 'a { color: red; } }\nb { color: blue; }\n');
    await assert.rejects(
        compile({ ...cssOptions, logLevel: 'silent', entryPoints: [entry], outfile: path.join(dir, 'out/broken.css') }),
        /Unexpected "}"/,
    );
});

test('CSS válido passa', async () => {
    const entry = path.join(dir, 'ok.css');
    writeFileSync(entry, 'a { color: red; }\n');
    await compile({ ...cssOptions, logLevel: 'silent', entryPoints: [entry], outfile: path.join(dir, 'out/ok.css') });
    assert.ok(existsSync(path.join(dir, 'out/ok.css')));
});

test('swapInto troca os arquivos e apaga os que sobraram do build anterior', () => {
    const out = path.join(dir, 'built');
    const next = path.join(dir, 'built.next');
    mkdirSync(path.join(out, 'fonts'), { recursive: true });
    writeFileSync(path.join(out, 'screen.css'), 'velho');
    writeFileSync(path.join(out, 'fonts/a-OLD.woff2'), 'velho');
    mkdirSync(path.join(next, 'fonts'), { recursive: true });
    writeFileSync(path.join(next, 'screen.css'), 'novo');
    writeFileSync(path.join(next, 'fonts/a-NEW.woff2'), 'novo');

    swapInto(next, out);

    assert.equal(readFileSync(path.join(out, 'screen.css'), 'utf8'), 'novo');
    assert.ok(existsSync(path.join(out, 'fonts/a-NEW.woff2')));
    assert.ok(!existsSync(path.join(out, 'fonts/a-OLD.woff2')));
    assert.ok(!existsSync(next));
});

test('swapInto cria a pasta de destino quando ela não existe', () => {
    const out = path.join(dir, 'fresh');
    const next = path.join(dir, 'fresh.next');
    mkdirSync(next, { recursive: true });
    writeFileSync(path.join(next, 'main.js'), 'x');
    swapInto(next, out);
    assert.ok(existsSync(path.join(out, 'main.js')));
});

test('o minificador mantém o content de reserva antes do content com texto alternativo', async () => {
    const entry = path.join(dir, 'fallback.css');
    writeFileSync(entry, 'hr::before { content: "∗ ∗ ∗"; content: "∗ ∗ ∗" / ""; }\n');
    const outfile = path.join(dir, 'out/fallback.css');
    await compile({ ...cssOptions, logLevel: 'silent', entryPoints: [entry], outfile });
    const css = readFileSync(outfile, 'utf8');
    assert.match(css, /content:\s*"[^"]+";\s*content:\s*"[^"]+"\s*\/\s*""/);
});
