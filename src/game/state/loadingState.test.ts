import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLoadingMessage,
  areAssetsLoaded,
  clampProgress,
  createLoadingSession,
  filterUnloadedAssets,
  finalizeLoadBatch,
  formatProgressPercent,
  getLoadingMessageText,
  LOADING_FLAVOR_MESSAGES,
  recordAssetFailed,
  recordAssetLoaded,
  recordLoaderProgress,
} from './loadingState';

test('filterUnloadedAssets skips already-cached textures to avoid duplicate downloads', () => {
  const manifest = [
    { key: 'title_bg', path: '/assets/title.jpg' },
    { key: 'counter_bg', path: '/assets/counter.jpg' },
    { key: 'clara', path: '/assets/clara.png' },
  ];
  const cache = new Set(['title_bg', 'clara']);

  const remaining = filterUnloadedAssets(manifest, (key) => cache.has(key));
  assert.deepEqual(remaining, [{ key: 'counter_bg', path: '/assets/counter.jpg' }]);
  assert.equal(areAssetsLoaded(manifest, (key) => cache.has(key)), false);

  cache.add('counter_bg');
  assert.equal(areAssetsLoaded(manifest, (key) => cache.has(key)), true);
});

test('progress clamping and percentage formatting reflect real loader progress honestly', () => {
  assert.equal(clampProgress(-0.2), 0);
  assert.equal(clampProgress(Number.NaN), 0);
  assert.equal(clampProgress(0.42), 0.42);
  assert.equal(clampProgress(1.4), 1);

  assert.equal(formatProgressPercent(0), '0%');
  assert.equal(formatProgressPercent(0.376), '38%');
  assert.equal(formatProgressPercent(1), '100%');
});

test('loading session tracks real progress and transitions cleanly when all assets succeed', () => {
  let session = createLoadingSession(3);
  assert.equal(session.phase, 'loading');
  assert.equal(session.progress, 0);

  session = recordAssetLoaded(session, 'a');
  session = recordLoaderProgress(session, 0.34);
  assert.equal(formatProgressPercent(session.progress), '34%');

  session = recordAssetLoaded(session, 'b');
  session = recordAssetLoaded(session, 'c');
  session = recordLoaderProgress(session, 1);
  session = finalizeLoadBatch(session);

  assert.equal(session.phase, 'ready');
  assert.equal(session.progress, 1);
  assert.equal(getLoadingMessageText(session), 'Opening the doors...');
});

test('loading failure blocks ready transition and preserves failed asset list for retry', () => {
  let session = createLoadingSession(2, 1);
  session = recordAssetLoaded(session, 'ok_asset');
  session = recordAssetFailed(session, {
    key: 'broken_asset',
    path: '/assets/broken.png',
    fileType: 'image',
  });
  // Duplicate failure events for the same key do not double-count
  session = recordAssetFailed(session, {
    key: 'broken_asset',
    path: '/assets/broken.png',
    fileType: 'image',
  });

  session = finalizeLoadBatch(session);
  assert.equal(session.phase, 'error');
  assert.equal(session.failedAssets.length, 1);
  assert.match(getLoadingMessageText(session), /1 essential kitchen asset/);
});

test('rotating loading messages cycle smoothly while loading and pause when complete', () => {
  let session = createLoadingSession(5);
  const first = getLoadingMessageText(session);
  assert.equal(first, LOADING_FLAVOR_MESSAGES[0]);

  session = advanceLoadingMessage(session);
  assert.equal(getLoadingMessageText(session), LOADING_FLAVOR_MESSAGES[1]);

  // Zero-queued cached load starts immediately ready
  const cachedSession = createLoadingSession(0);
  assert.equal(cachedSession.phase, 'ready');
  assert.equal(cachedSession.progress, 1);
});
