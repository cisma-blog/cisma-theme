// Unit tests for pure reading progress math in theme/assets/js/modules/progress.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeArticleProgress } from '../../theme/assets/js/modules/progress.js';

test('computeArticleProgress clamps before start and past end, and interpolates linearly in between', () => {
    const metrics = {
        articleTop: 1000,
        articleHeight: 2000,
        viewportHeight: 800,
        scrollHeight: 4000,
    };
    // start = 200, end = min(3200, 2200) = 2200, span = 2000
    assert.equal(computeArticleProgress({ ...metrics, scrollY: 0 }), 0);
    assert.equal(computeArticleProgress({ ...metrics, scrollY: 200 }), 0);
    assert.equal(computeArticleProgress({ ...metrics, scrollY: 700 }), 0.25);
    assert.equal(computeArticleProgress({ ...metrics, scrollY: 1200 }), 0.5);
    assert.equal(computeArticleProgress({ ...metrics, scrollY: 2200 }), 1);
    assert.equal(computeArticleProgress({ ...metrics, scrollY: 3200 }), 1);
});

test('computeArticleProgress caps end at document maxScroll and returns 0 when range is empty', () => {
    // Article bottom extends past document scroll end (or equals it)
    const docCapped = {
        articleTop: 400,
        articleHeight: 1600,
        viewportHeight: 800,
        scrollHeight: 1800,
    };
    // start = 0, maxScroll = 1000, end = min(1000, 1200) = 1000
    assert.equal(computeArticleProgress({ ...docCapped, scrollY: 500 }), 0.5);
    assert.equal(computeArticleProgress({ ...docCapped, scrollY: 1000 }), 1);

    // Non-scrollable document
    assert.equal(computeArticleProgress({
        articleTop: 200,
        articleHeight: 400,
        viewportHeight: 800,
        scrollHeight: 800,
        scrollY: 0,
    }), 0);
});
