import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { GAME_SEASONS } from './seasonCalendar';
import { COUNTER_FRONT_URL, COUNTER_WORKTOP_URL, getCounterDecorUrls } from '../views/counterLayout';
import {
  DEFAULT_ROOM_IMAGE,
  ROOM_TIMES_OF_DAY,
  getAllSeasonalRoomUrls,
  getRoomTimeOfDay,
  getSeasonalRoomSelection,
  getUpcomingSeasonalRoom,
  hasSeasonalRoomArt,
  resolveSeasonalRoom,
} from './seasonalRoomResolver';

const publicFile = (url: string): string => `public${url}`;

test('the shift clock maps to one room slot at each boundary', () => {
  assert.equal(getRoomTimeOfDay(720), 'morning');
  assert.equal(getRoomTimeOfDay(779), 'morning');
  assert.equal(getRoomTimeOfDay(780), 'afternoon');
  assert.equal(getRoomTimeOfDay(1019), 'afternoon');
  assert.equal(getRoomTimeOfDay(1020), 'evening');
  assert.equal(getRoomTimeOfDay(1169), 'evening');
  assert.equal(getRoomTimeOfDay(1170), 'night');
  assert.equal(getRoomTimeOfDay(720, 'opening'), 'morning');
  assert.equal(getRoomTimeOfDay(720, 'day_end'), 'night');
});

test('every season and time resolves to art of the same season, ending in the default room', () => {
  for (const season of GAME_SEASONS) {
    for (const slot of ROOM_TIMES_OF_DAY) {
      const { candidates } = getSeasonalRoomSelection(season, slot);
      const expectedFirst = hasSeasonalRoomArt(season, slot)
        ? `seasonal_room_${season}_${slot}`
        : `seasonal_room_${season}_afternoon`;
      assert.equal(candidates[0]?.textureKey, expectedFirst);
      assert.equal(candidates.at(-1), DEFAULT_ROOM_IMAGE);
    }
  }
  assert.equal(hasSeasonalRoomArt('spring', 'morning'), false);
  assert.equal(hasSeasonalRoomArt('winter', 'morning'), false);
});

test('room selection follows the seven-day season calendar and is stable', () => {
  assert.equal(resolveSeasonalRoom(1, 800).key, 'spring_afternoon');
  assert.equal(resolveSeasonalRoom(7, 800).key, 'spring_afternoon');
  assert.equal(resolveSeasonalRoom(8, 800).key, 'summer_afternoon');
  assert.equal(resolveSeasonalRoom(15, 1100).key, 'autumn_evening');
  assert.equal(resolveSeasonalRoom(22, 1200).key, 'winter_night');
  assert.deepEqual(resolveSeasonalRoom(9, 1100), resolveSeasonalRoom(9, 1100));
  assert.equal(
    getUpcomingSeasonalRoom(resolveSeasonalRoom(8, 800))?.key,
    'summer_evening',
  );
  assert.equal(getUpcomingSeasonalRoom(resolveSeasonalRoom(8, 1200)), null);
});

test('every seasonal room image exists and stays light enough for mobile', () => {
  const urls = getAllSeasonalRoomUrls();
  assert.equal(urls.length, 15);
  for (const url of urls) {
    assert.ok(existsSync(publicFile(url)), `${url} is missing`);
    assert.ok(statSync(publicFile(url)).size < 700_000, `${url} is too large`);
  }
});

test('the counter and its decorations for every season exist and stay light', () => {
  const decor = GAME_SEASONS.flatMap((season) => Object.values(getCounterDecorUrls(season)));
  assert.equal(new Set(decor).size, GAME_SEASONS.length * 2);
  for (const url of [COUNTER_WORKTOP_URL, COUNTER_FRONT_URL, ...decor]) {
    assert.ok(existsSync(publicFile(url)), `${url} is missing`);
    assert.ok(statSync(publicFile(url)).size < 300_000, `${url} is too large`);
  }
});
