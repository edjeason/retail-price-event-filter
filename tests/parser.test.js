const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  parsePriceEventText,
  filterByStore,
  mergeParsedFiles,
  normalizeStoreId,
} = require('../src/parser.js');

const samplePath = path.join(__dirname, '..', 'samples', 'sample-price-events.txt');
const sampleText = fs.readFileSync(samplePath, 'utf8');

test('parses concatenated RPT-PE01 reports separated by *** END OF REPORT ***', () => {
  const parsed = parsePriceEventText(sampleText, 'sample-price-events.txt');

  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.events.length, 3);
  assert.deepEqual(
    parsed.events.map((e) => e.eventId),
    ['992601', '994043', '993589']
  );

  // Event 992601 spans Page 1 and Page 2 seamlessly
  const ev1 = parsed.events[0];
  assert.equal(ev1.pageCount, 2);
  assert.equal(ev1.items.length, 17);
  assert.equal(ev1.isPermanent, true);
  assert.equal(ev1.eventDescription, 'REGULAR F&V PRICE UPDATE');
  assert.equal(ev1.company, 'ACC Supermarket');

  // Event 994043 is a dated promo
  const ev2 = parsed.events[1];
  assert.equal(ev2.isPermanent, false);
  assert.equal(ev2.startDate, '10/09/26');
  assert.equal(ev2.endDate, '10/11/26');
  assert.equal(ev2.items.length, 7);

  // Event 993589 preserves trailing numbers in product descriptions
  const ev3 = parsed.events[2];
  assert.equal(ev3.items.length, 5);
  assert.equal(ev3.items[0].description, 'CDO Reg Cooked Ham 2');
  assert.equal(ev3.items[0].basedOnPrice, 115);
  assert.equal(ev3.items[0].eventPrice, 109);
  assert.equal(ev3.items[4].description, 'Peacock Prem. Rice 5');
  assert.equal(ev3.items[4].basedOnPrice, 315.5);
  assert.equal(ev3.items[4].eventPrice, 295);
});

test('classifies price increases, decreases, and unchanged items accurately', () => {
  const parsed = parsePriceEventText(sampleText, 'sample-price-events.txt');
  const items = parsed.events[0].items;

  const kimchi = items.find((i) => i.product === '3428795');
  assert.equal(kimchi.changeType, 'SAME');
  assert.equal(kimchi.diff, 0);

  const garlic = items.find((i) => i.product === '4073772');
  assert.equal(garlic.changeType, 'DOWN');
  assert.equal(garlic.diff, -5);

  const watermelon = items.find((i) => i.product === '4085371');
  assert.equal(watermelon.changeType, 'UP');
  assert.equal(watermelon.diff, 10);
});

test('filters strictly by exact Store ID (no substring false positives)', () => {
  const parsed = parsePriceEventText(sampleText, 'sample-price-events.txt');

  // Store 715 is in 992601 and 994043, NOT in 993589
  const s715 = filterByStore(parsed, '715');
  assert.equal(s715.isAffected, true);
  assert.deepEqual(
    s715.events.map((e) => e.eventId),
    ['992601', '994043']
  );
  assert.equal(s715.summary.totalItems, 24);
  assert.equal(s715.summary.increases, 5);
  assert.equal(s715.summary.decreases, 14);
  assert.equal(s715.summary.unchanged, 5);

  // Store 832 is in ALL 3 events
  const s832 = filterByStore(parsed, 'Store 832');
  assert.equal(s832.storeId, '832');
  assert.equal(s832.events.length, 3);
  assert.equal(s832.summary.totalItems, 29);

  // Store 1234 is NOT affected by any event
  const s1234 = filterByStore(parsed, '1234');
  assert.equal(s1234.isAffected, false);
  assert.equal(s1234.events.length, 0);
  assert.equal(s1234.summary.totalItems, 0);

  // Substring guard: '71' must NOT match '715' or '714'
  const s71 = filterByStore(parsed, '71');
  assert.equal(s71.isAffected, false);
});

test('handles CHAIN-level events with no SELECTED STORES list', () => {
  const chainReport = `
RPT-PE01                                  ACC Supermarket                         Time- 08:00:00     Date: 10/10/26
                                      PRICE EVENT LISTING                                            Page      1
Currency Code: PHP                      Price Book: RET
  Event  Event Description                 Level  Start Date  End Date  Event Reason
999001   CHAINWIDE RICE ROLLBACK           CHAIN   10/10/26   99/99/99        PRICE ADJUSTMENT
 Product       Description                Mlt     Based On   Mlt     Event               UPC     On Date   Off Date     End
 3875824       Peacock Prem. Rice 5        1       315.500    1    299.000 000002800038758241   10/10/26   99/99/99
                                         *** END OF REPORT ***
`;
  const parsed = parsePriceEventText(chainReport, 'chain.txt');
  const anyStore = filterByStore(parsed, '1234');
  assert.equal(anyStore.isAffected, true);
  assert.equal(anyStore.events[0].appliesToAllStores, true);
});

test('merges multiple uploaded files cleanly', () => {
  const p1 = parsePriceEventText(sampleText, 'morning.txt');
  const p2 = parsePriceEventText(sampleText, 'afternoon.txt');
  const merged = mergeParsedFiles([p1, p2]);
  assert.equal(merged.events.length, 6);
  assert.equal(merged.sourceFiles.length, 2);
  assert.equal(normalizeStoreId('#715'), '715');
});
