const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { parsePriceEventText, filterByStore } = require('../src/parser.js');

const stressTxtPath = path.join(__dirname, '..', 'samples', 'stress-test-price-events.txt');
const truthPath = path.join(__dirname, '..', 'samples', 'stress-test-truth.json');

test('stress test: parses 12 concatenated multi-page events with 282 items and ZERO warnings', () => {
  const raw = fs.readFileSync(stressTxtPath, 'utf8');
  const truth = JSON.parse(fs.readFileSync(truthPath, 'utf8'));

  const parsed = parsePriceEventText(raw, 'stress-test-price-events.txt');

  assert.equal(
    parsed.warnings.length,
    0,
    `Expected 0 warnings, got ${parsed.warnings.length}:\n${parsed.warnings.join('\n')}`
  );
  assert.equal(parsed.events.length, truth.totalEvents);
  assert.equal(parsed.totalItems, truth.totalItems);

  for (let i = 0; i < truth.events.length; i++) {
    const exp = truth.events[i];
    const act = parsed.events[i];
    assert.equal(act.eventId, exp.eventId, `Event index ${i} mismatch`);
    assert.equal(act.items.length, exp.itemCount, `Event ${exp.eventId} item count mismatch`);
    assert.equal(act.pageCount, exp.pageCount, `Event ${exp.eventId} page count mismatch`);
  }
});

test('stress test: parses comma-formatted prices (>= 1,000), short 4-digit PLUs, and multi-buy MLT changes', () => {
  const raw = fs.readFileSync(stressTxtPath, 'utf8');
  const parsed = parsePriceEventText(raw, 'stress-test-price-events.txt');

  // Comma-formatted high price item (Sinandomeng Rice 25kg / Jasmine Rice Sack 50kg)
  const ev3 = parsed.events.find((e) => e.eventId === '993589');
  const highItems = ev3.items.filter((i) => i.basedOnPrice >= 1000);
  assert.ok(highItems.length >= 8, `Expected >= 8 comma-priced items, got ${highItems.length}`);
  assert.ok(highItems.every((i) => !Number.isNaN(i.basedOnPrice) && !Number.isNaN(i.eventPrice)));

  // Short 4-digit PLU in event 992601
  const ev1 = parsed.events.find((e) => e.eventId === '992601');
  const shortPlu = ev1.items.find((i) => i.upc === '4011');
  assert.ok(shortPlu, 'Expected 4-digit PLU 4011 to parse cleanly');

  // Multi-buy MLT_CHANGE in event 994210
  const evBundle = parsed.events.find((e) => e.eventId === '994210');
  const mltItem = evBundle.items.find((i) => i.changeType === 'MLT_CHANGE');
  assert.ok(mltItem, 'Expected MLT_CHANGE item in bundle promo event');
  assert.equal(mltItem.baseMlt, 1);
  assert.equal(mltItem.eventMlt, 2);
});

test('stress test: exact Store ID isolation across substring traps (71, 714, 715, 1715, 7150, 1234)', () => {
  const raw = fs.readFileSync(stressTxtPath, 'utf8');
  const truth = JSON.parse(fs.readFileSync(truthPath, 'utf8'));
  const parsed = parsePriceEventText(raw, 'stress-test-price-events.txt');

  const checkStore = (storeId) => {
    const expectedEvents = truth.events.filter((e) => e.stores.includes(storeId));
    const expectedItems = expectedEvents.reduce((sum, e) => sum + e.itemCount, 0);
    const res = filterByStore(parsed, storeId);
    assert.equal(res.events.length, expectedEvents.length, `Store ${storeId} event count mismatch`);
    assert.equal(res.summary.totalItems, expectedItems, `Store ${storeId} item count mismatch`);
    assert.equal(res.isAffected, expectedEvents.length > 0);
  };

  checkStore('71');
  checkStore('714');
  checkStore('715');
  checkStore('1715');
  checkStore('7150');
  checkStore('832');
  checkStore('1234'); // Unaffected store -> 0 events, 0 items
});
