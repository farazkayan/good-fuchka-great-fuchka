import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { GAME_WIDTH } from '../constants';
import {
  applyScreenPinnedScrollFactor,
  computePhaserHitTestPoint,
  computeSliderRatioFromLocalX,
  type ScrollFactorNode,
} from './screenOverlay';

interface MockGameObject extends ScrollFactorNode {
  name: string;
  scrollFactorX: number;
  scrollFactorY: number;
  list?: MockGameObject[];
  setScrollFactor: (x: number, y?: number) => MockGameObject;
}

function createMockNode(
  name: string,
  children?: MockGameObject[],
): MockGameObject {
  const node: MockGameObject = {
    name,
    scrollFactorX: 1,
    scrollFactorY: 1,
    ...(children ? { list: children } : {}),
    setScrollFactor(x: number, y = x) {
      node.scrollFactorX = x;
      node.scrollFactorY = y;
      return node;
    },
  };
  return node;
}

test('applyScreenPinnedScrollFactor recursively pins deeply nested overlay containers, hit zones, and blocking veils to scrollFactor(0, 0)', () => {
  const resumeHit = createMockNode('resumeHitZone');
  const resumeButton = createMockNode('resumeButtonContainer', [
    createMockNode('resumeBg'),
    createMockNode('resumeLabel'),
    resumeHit,
  ]);
  const mainPanel = createMockNode('mainPanel', [resumeButton]);
  const veil = createMockNode('blockingVeil');
  const root = createMockNode('pauseOverlayRoot', [veil, mainPanel]);

  // Simulate the pre-fix state where only root.setScrollFactor(0) was called
  root.setScrollFactor(0);
  assert.equal(root.scrollFactorX, 0);
  assert.equal(veil.scrollFactorX, 1);
  assert.equal(resumeHit.scrollFactorX, 1);

  // Apply shared recursive pinning fix
  const pinnedCount = applyScreenPinnedScrollFactor(root);
  assert.equal(pinnedCount, 7);
  assert.equal(root.scrollFactorX, 0);
  assert.equal(root.scrollFactorY, 0);
  assert.equal(veil.scrollFactorX, 0);
  assert.equal(veil.scrollFactorY, 0);
  assert.equal(mainPanel.scrollFactorX, 0);
  assert.equal(resumeButton.scrollFactorX, 0);
  assert.equal(resumeHit.scrollFactorX, 0);
  assert.equal(resumeHit.scrollFactorY, 0);
});

test('applyScreenPinnedScrollFactor re-pins dynamically recreated interactive children after overlay render()', () => {
  const dynamicLayer = createMockNode('dynamicLayer', []);
  const root = createMockNode('recipeBookRoot', [
    createMockNode('veil'),
    dynamicLayer,
  ]);

  applyScreenPinnedScrollFactor(root);

  // Simulate render() calling dynamicLayer.removeAll(true) and adding fresh buttons
  const freshCloseRibbonHit = createMockNode('closeRibbonHit');
  const freshRecipeSlotHit = createMockNode('recipeSlotHit');
  dynamicLayer.list = [
    createMockNode('closeRibbonContainer', [freshCloseRibbonHit]),
    createMockNode('recipeSlotContainer', [freshRecipeSlotHit]),
  ];

  assert.equal(freshCloseRibbonHit.scrollFactorX, 1);
  assert.equal(freshRecipeSlotHit.scrollFactorX, 1);

  applyScreenPinnedScrollFactor(root);
  assert.equal(freshCloseRibbonHit.scrollFactorX, 0);
  assert.equal(freshCloseRibbonHit.scrollFactorY, 0);
  assert.equal(freshRecipeSlotHit.scrollFactorX, 0);
  assert.equal(freshRecipeSlotHit.scrollFactorY, 0);
});

test('applyScreenPinnedScrollFactor handles null, undefined, and cyclic container graphs safely', () => {
  assert.equal(applyScreenPinnedScrollFactor(null), 0);
  assert.equal(applyScreenPinnedScrollFactor(undefined), 0);

  const a = createMockNode('a', []);
  const b = createMockNode('b', [a]);
  a.list!.push(b);

  assert.equal(applyScreenPinnedScrollFactor(a), 2);
  assert.equal(a.scrollFactorX, 0);
  assert.equal(b.scrollFactorX, 0);
});

test('Phaser hitTest coordinates align identically in Counter (scrollX=0), mid-slide (640), and Kitchen (1280) when scrollFactor=0', () => {
  const buttonScreenX = 640;
  const buttonScreenY = 306;

  // Pre-fix bug: leaf hit zone with scrollFactorX=1 in Kitchen (scrollX=1280)
  // shifts hit-test coordinate by +1280px off-target
  const brokenKitchenHit = computePhaserHitTestPoint(
    buttonScreenX,
    buttonScreenY,
    GAME_WIDTH,
    0,
    1,
    1,
  );
  assert.equal(brokenKitchenHit.x, buttonScreenX + GAME_WIDTH);

  // Post-fix: leaf hit zone pinned to scrollFactor(0, 0) lands on exact screen coordinates
  for (const cameraScrollX of [0, GAME_WIDTH / 2, GAME_WIDTH]) {
    const fixedHit = computePhaserHitTestPoint(
      buttonScreenX,
      buttonScreenY,
      cameraScrollX,
      0,
      0,
      0,
    );
    assert.deepEqual(fixedHit, { x: buttonScreenX, y: buttonScreenY });
  }
});

test('computeSliderRatioFromLocalX computes zoom- and scroll-invariant Settings volume values', () => {
  const padding = 12;
  const trackW = 280;

  assert.equal(computeSliderRatioFromLocalX(padding, padding, trackW), 0);
  assert.equal(computeSliderRatioFromLocalX(padding + trackW / 2, padding, trackW), 0.5);
  assert.equal(computeSliderRatioFromLocalX(padding + trackW, padding, trackW), 1);

  // Clamps padding overshoots cleanly
  assert.equal(computeSliderRatioFromLocalX(0, padding, trackW), 0);
  assert.equal(computeSliderRatioFromLocalX(trackW + padding * 2, padding, trackW), 1);

  // Snaps to 5% increments (20 steps)
  assert.equal(computeSliderRatioFromLocalX(padding + trackW * 0.74, padding, trackW), 0.75);
});

test('every screen-pinned overlay in src/game/ui applies recursive scrollFactor pinning', () => {
  const overlayFiles = [
    'PauseMenuOverlay.ts',
    'SettingsOverlay.ts',
    'MyPadOverlay.ts',
    'RecipeBookOverlay.ts',
    'DayOpeningOverlay.ts',
    'DayEndReceiptOverlay.ts',
    'AfterHoursManagementOverlay.ts',
  ];

  for (const fileName of overlayFiles) {
    const fullPath = resolve(process.cwd(), 'src/game/ui', fileName);
    const source = readFileSync(fullPath, 'utf8');
    assert.ok(
      source.includes('createScreenPinnedContainer'),
      `${fileName} must use createScreenPinnedContainer`,
    );
    assert.ok(
      source.includes('applyScreenPinnedScrollFactor(this.root)'),
      `${fileName} must call applyScreenPinnedScrollFactor(this.root)`,
    );
  }
});
