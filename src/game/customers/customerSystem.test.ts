import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import {
  buildOrderForCustomer,
  recordCustomerVisit,
  spawnNextCustomerOrder,
} from './customerSpawner';
import type { CustomerVisitRecord } from './customerTypes';

test('customer roster defines 12 distinct multicultural illustrated characters with unique dialogue and preferences', () => {
  assert.ok(CUSTOMER_ROSTER.length >= 8 && CUSTOMER_ROSTER.length <= 12);
  assert.equal(CUSTOMER_ROSTER.length, 12);

  const ids = new Set<string>();
  const names = new Set<string>();
  const archetypes = new Set<string>();
  const neutralTextures = new Set<string>();

  for (const character of CUSTOMER_ROSTER) {
    assert.ok(!ids.has(character.id), `Duplicate id: ${character.id}`);
    assert.ok(!names.has(character.name), `Duplicate name: ${character.name}`);
    assert.ok(
      !archetypes.has(character.archetype),
      `Duplicate archetype: ${character.archetype}`,
    );
    assert.ok(
      !neutralTextures.has(character.visuals.neutralTexture),
      `Duplicate texture: ${character.visuals.neutralTexture}`,
    );

    ids.add(character.id);
    names.add(character.name);
    archetypes.add(character.archetype);
    neutralTextures.add(character.visuals.neutralTexture);

    assert.ok(character.orderVariants.length >= 1);
    assert.ok(character.waitingLines.length >= 2);
    assert.ok(character.readyLines.length >= 2);
    assert.ok(character.reactions.perfect.length >= 2);
    assert.ok(character.reactions.good.length >= 2);
    assert.ok(character.reactions.needsWork.length >= 2);

    for (const variant of character.orderVariants) {
      assert.ok(variant.spec.pieceCount === 4 || variant.spec.pieceCount === 6);
      assert.ok(variant.requestLines.length >= 1);
      assert.ok(variant.clarificationLine.length > 10);
    }
  }
});

test('weighted customer spawner never repeats customers back-to-back and delivers rich cast variety', () => {
  let recent: string[] = ['clara'];
  let records: Record<string, CustomerVisitRecord> = {};
  const seen = new Set<string>(['clara']);

  for (let i = 2; i <= 40; i += 1) {
    const prevId = recent[recent.length - 1];
    const order = spawnNextCustomerOrder({
      orderId: i,
      dayNumber: Math.ceil(i / 8),
      recentCustomerIds: recent,
      visitRecords: records,
    });

    assert.notEqual(
      order.customerId,
      prevId,
      `Customer ${order.customerId} repeated immediately on order #${i}`,
    );

    seen.add(order.customerId);
    records = recordCustomerVisit(records, order.customerId, 'perfect', 1);
    recent = [...recent.slice(-4), order.customerId];
  }

  assert.ok(
    seen.size >= 9,
    `Expected broad cast variety (>=9 unique characters), saw ${seen.size}`,
  );
});

test('returning visit records trigger personalized returning-customer dialogue', () => {
  const nabil = getCustomerById('nabil');
  const firstOrder = buildOrderForCustomer(nabil, {
    orderId: 1,
    random: () => 0,
  });
  assert.equal(firstOrder.isReturningCustomer, false);

  const records = recordCustomerVisit({}, 'nabil', 'perfect', 1);
  assert.equal(records.nabil?.visitCount, 1);
  assert.equal(records.nabil?.perfectCount, 1);

  const secondOrder = buildOrderForCustomer(nabil, {
    orderId: 2,
    visitRecord: records.nabil,
    random: () => 0,
  });
  assert.equal(secondOrder.isReturningCustomer, true);
  assert.notEqual(secondOrder.requestDialogue, firstOrder.requestDialogue);
});
