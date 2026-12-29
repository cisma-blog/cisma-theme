// Unit tests for pure footnote and heading helpers in theme/assets/js/modules/post-parser.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    parseFootnoteDefinition,
    findFootnoteRefs,
    classifyHeading,
} from '../../theme/assets/js/modules/post-parser.js';

test('parseFootnoteDefinition parses [n]: and [^n]: with leading whitespace and rejects non-definitions', () => {
    assert.deepEqual(parseFootnoteDefinition('[1]: Note body'), { id: '1', prefixLength: 5 });
    assert.deepEqual(parseFootnoteDefinition('  [^12]:   Indented note'), { id: '12', prefixLength: 11 });
    assert.deepEqual(parseFootnoteDefinition('[3]:No space after colon'), { id: '3', prefixLength: 4 });

    for (const input of ['', 'Body [1]: inline', '[abc]: non-numeric', '[1] missing colon', null, undefined]) {
        assert.equal(parseFootnoteDefinition(input), null, String(input));
    }
});

test('findFootnoteRefs returns only known IDs and stays stateless across repeated calls', () => {
    const known = new Set(['1', '12']);
    const text = 'First[1], unknown[9], caret[^12], repeat[1].';

    const first = findFootnoteRefs(text, known);
    const second = findFootnoteRefs(text, known);
    assert.deepEqual(first, [
        { id: '1', index: 5, length: 3 },
        { id: '12', index: 27, length: 5 },
        { id: '1', index: 40, length: 3 },
    ]);
    assert.deepEqual(second, first);

    const mapKnown = new Map([['2', 'frag']]);
    assert.deepEqual(findFootnoteRefs('Item [2] and [1]', mapKnown), [{ id: '2', index: 5, length: 3 }]);
    assert.deepEqual(findFootnoteRefs('No markers here', known), []);
    assert.deepEqual(findFootnoteRefs(null, known), []);
    assert.deepEqual(findFootnoteRefs('[1]', null), []);
});

test('classifyHeading recognizes notes and references headings case- and whitespace-insensitively', () => {
    for (const heading of ['Notas', '  notas  ', 'NOTES', 'Notes']) {
        assert.equal(classifyHeading(heading), 'notes', heading);
    }
    for (const heading of ['Referências', '  referências ', 'BIBLIOGRAFIA', 'References']) {
        assert.equal(classifyHeading(heading), 'references', heading);
    }
    for (const heading of ['Introdução', 'Notas técnicas', 'References list', '', null, undefined]) {
        assert.equal(classifyHeading(heading), null, String(heading));
    }
});
