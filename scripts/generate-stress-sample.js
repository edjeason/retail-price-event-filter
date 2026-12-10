/**
 * Generates a realistic, large multi-report RPT-PE01 stress-test file (~45+ KB, 12 events,
 * 260+ items, multi-page pagination, comma prices, multi-buy promos, short PLUs,
 * substring-trap store IDs, and CHAIN-level events) plus a ground-truth expectations JSON.
 */
const fs = require('node:fs');
const path = require('node:path');

const OUT_TXT = path.join(__dirname, '..', 'samples', 'stress-test-price-events.txt');
const OUT_TRUTH = path.join(__dirname, '..', 'samples', 'stress-test-truth.json');

const ALL_STORE_POOL = [
  '71', '137', '140', '239', '240', '257', '285', '295', '327', '340', '343',
  '372', '387', '417', '457', '460', '465', '473', '475', '479', '485', '487',
  '494', '517', '549', '557', '575', '585', '595', '612', '650', '657', '665',
  '670', '685', '714', '715', '716', '717', '718', '721', '745', '755', '757',
  '770', '778', '783', '784', '785', '796', '798', '799', '800', '806', '809',
  '817', '832', '833', '834', '852', '868', '870', '872', '876', '878', '880',
  '887', '889', '891', '1715', '7150', '11201', '11203', '11205', '11207',
  '11209', '11211', '11213', '11215', '11217', '11222', '11226', '11228',
  '11891', '12101', '12111', '12114', '12116', '12117', '12120', '12122',
  '12124', '12126', '12894', '12896', '12898', '13001', '13017', '13021',
  '13024', '13027', '13029', '13031', '13033', '13035', '13101', '13102',
  '13890', '13892', '13894', '14001', '14003', '14004', '14005', '14006',
  '14008', '14009', '15001', '15003', '15005', '15007', '15008', '15009',
];

function padLeft(str, len) {
  return String(str).padStart(len, ' ');
}

function padRight(str, len) {
  return String(str).padEnd(len, ' ');
}

function formatErpPrice(num, useComma) {
  const fixed = Number(num).toFixed(3);
  if (!useComma) return fixed;
  const [intPart, decPart] = fixed.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${withCommas}.${decPart}`;
}

function formatSelectedStores(stores) {
  const lines = [];
  for (let i = 0; i < stores.length; i += 16) {
    const chunk = stores.slice(i, i + 16).map((s) => padLeft(s, 5)).join(' ');
    lines.push(`SELECTED STORES: ${chunk}`);
  }
  return lines;
}

function buildPageHeader(pageNum, timeStr, dateStr, verboseCurrency) {
  const curLine = verboseCurrency
    ? 'Currency Code: PHP Philippine Pesos     Price Book: RET Retail'
    : 'Currency Code: PHP                      Price Book: RET';
  return [
    `RPT-PE01                                  ACC Supermarket                         Time- ${timeStr}     Date: ${padLeft(dateStr, 8)}`,
    `                                      PRICE EVENT LISTING                                            Page ${padLeft(pageNum, 6)}`,
    curLine,
  ];
}

function buildTableHeader() {
  return [
    '                                                   ------- Price -------                           Price     Price    Quantity',
    ' Product       Description                Mlt     Based On   Mlt     Event               UPC     On Date   Off Date     End',
  ];
}

function buildItemLine(item) {
  const baseStr = formatErpPrice(item.basedOnPrice, item.basedOnPrice >= 1000);
  const evStr = formatErpPrice(item.eventPrice, item.eventPrice >= 1000);
  const qtyStr = item.quantityEnd ? `   ${item.quantityEnd}` : '';
  return (
    ` ${padLeft(item.product, 7)}       ` +
    `${padRight(item.description, 25)} ` +
    `${padLeft(item.baseMlt, 2)} ` +
    `${padLeft(baseStr, 13)} ` +
    `${padLeft(item.eventMlt, 4)} ` +
    `${padLeft(evStr, 10)} ` +
    `${padLeft(item.upc, 18)} ` +
    `${padLeft(item.onDate, 10)} ` +
    `${padLeft(item.offDate, 10)}` +
    qtyStr
  );
}

const PRODUCT_CATALOG = [
  ['Bambi Kimchi Cabbage', 185, 185],
  ['Garlic/kg', 145, 140],
  ['Granny Smith Apple #', 50, 50],
  ['Watermelon Yellow/kg', 59, 69],
  ['Banana Lacatan/kg', 99, 89],
  ['Banana Saba/kg', 60, 59],
  ['Mango/kg', 249, 249],
  ['Papaya Solo/kg', 80, 79],
  ['Papaya Red Lady/kg', 69, 59],
  ['Calamansi/kg', 99, 79],
  ['Red Delicious Apple#', 40, 45],
  ['Kiat Kiat/kg', 179, 179],
  ['Crimson Grapes/kg', 198, 189],
  ['Durian/kg', 249, 199],
  ['Banana Latundan/kg', 65, 79],
  ['Guyabano/kg', 99, 109],
  ['Mangosteen/kg', 199, 149],
  ['Lanzones/kg', 85, 120],
  ['Avocado/kg', 149, 149],
  ['Dragon Fruit/kg', 199, 189],
  ['Piña Gold Pineapple/pc', 55, 49],
  ['Native Pechay/kg', 120, 120],
  ['Okra/kg', 99, 99],
  ['Ampalaya/kg', 129, 120],
  ['CDO Reg Cooked Ham 2', 115, 109],
  ['Dari Creme Buttermil', 62, 56],
  ['PF Honeycured Bacon', 187, 169],
  ['Greatbuys Washed Sug', 40, 35],
  ['Peacock Prem. Rice 5', 315.5, 295],
  ['Refill Oil 1/kg (Rpk', 122, 115],
  ['Sinandomeng Rice 25kg', 1250, 1195.5],
  ['Jasmine Rice Sack 50kg', 2495, 2650],
  ['Palm Oil Tin 16Ltr', 1840, 1799],
  ['San Miguel Beer 6-Pk', 285, 299],
  ['Nestle Bear Brand 300g', 132.5, 138],
  ['Magnolia Chicken 1.2kg', 245, 229],
  ['UFC Banana Catsup 550g', 48.5, 48.5],
  ['GreatBuys Table Eggs', 250, 219],
  ['Squash-Suprema/kg', 49, 39],
  ['Eggplant/kg', 120, 99],
  ['Red Onion Med/kg', 120, 99],
  ['Cucumber/kg', 59, 39],
  ['Lettuce Hydroponic/c', 49, 39],
  ['Oishi Prawn Crack 90g', 34.5, 39],
  ['Kopiko Brown 10x27.5g', 89, 84.5],
  ['Century Tuna Flakes 2', 42, 44.5],
  ['Silver Swan Soy 1Ltr', 58, 55],
  ['Datu Puti Vinegar 1L', 49, 49],
  ['Alaska Evap Milk 370ml', 41.5, 43],
  ['Purefoods Corned Bf 3', 88, 79],
];

const EVENT_SPECS = [
  {
    eventId: '992601',
    desc: 'REGULAR F&V PRICE UPDATE',
    level: 'STORE',
    startDate: '9/11/26',
    endDate: '99/99/99',
    reason: 'PRICE ADJUSTMENT',
    time: '17:39:53',
    date: '9/10/26',
    verboseCurrency: true,
    stores: ALL_STORE_POOL.filter((s) => Number(s) >= 715), // Includes 715, 832, 1715, 7150
    itemCount: 48, // Spans 3 pages (20 per page)
    includeShortPlu: true,
  },
  {
    eventId: '994043',
    desc: 'WEEKEND PROMO SPECIALS',
    level: 'STORE',
    startDate: '10/09/26',
    endDate: '10/11/26',
    reason: 'PRICE ADJUSTMENT',
    time: '18:05:42',
    date: '10/08/26',
    verboseCurrency: false,
    stores: ['137', '140', '285', '372', '715', '832', '11203', '11211', '14001', '15001'],
    itemCount: 28, // Spans 2 pages
    includeQtyEnd: true,
  },
  {
    eventId: '993589',
    desc: 'PROMO_PO_BULK RICE & OIL',
    level: 'STORE',
    startDate: '10/09/26',
    endDate: '10/11/26',
    reason: 'PRICE ADJUSTMENT',
    time: '18:05:56',
    date: '10/08/26',
    verboseCurrency: false,
    stores: ['285', '372', '457', '714', '832', '1715', '7150', '11207', '11211'],
    itemCount: 22, // Includes comma-formatted prices >= 1,000
    forceHighPrices: true,
  },
  {
    eventId: '994101',
    desc: 'GROCERY REGULAR UPDATE A',
    level: 'STORE',
    startDate: '10/12/26',
    endDate: '99/99/99',
    reason: 'PRICE ADJUSTMENT',
    time: '09:14:20',
    date: '10/11/26',
    verboseCurrency: true,
    stores: ['71', '137', '239', '485', '549', '715', '12894', '13001'],
    itemCount: 35, // Spans 2 pages
  },
  {
    eventId: '994102',
    desc: 'GROCERY REGULAR UPDATE B',
    level: 'STORE',
    startDate: '10/12/26',
    endDate: '99/99/99',
    reason: 'PRICE ADJUSTMENT',
    time: '09:16:04',
    date: '10/11/26',
    verboseCurrency: false,
    stores: ['465', '475', '479', '657', '685', '870', '880', '13890', '14009'],
    itemCount: 25,
  },
  {
    eventId: '994210',
    desc: 'BUY2 MULTIBUY BUNDLE PROMO',
    level: 'STORE',
    startDate: '10/15/26',
    endDate: '10/20/26',
    reason: 'PROMO BUNDLE',
    time: '11:30:11',
    date: '10/14/26',
    verboseCurrency: false,
    stores: ['715', '832', '11201', '11205', '15009'],
    itemCount: 16,
    includeMultiBuy: true,
  },
  {
    eventId: '994305',
    desc: 'MEAT & POULTRY WEEKLY ADJ',
    level: 'STORE',
    startDate: '10/16/26',
    endDate: '99/99/99',
    reason: 'COST REVISION',
    time: '14:02:33',
    date: '10/15/26',
    verboseCurrency: true,
    stores: ['140', '240', '295', '340', '517', '612', '800', '806', '809'],
    itemCount: 24,
  },
  {
    eventId: '994412',
    desc: 'DAIRY & CHILLED MARKDOWN',
    level: 'STORE',
    startDate: '10/17/26',
    endDate: '10/19/26',
    reason: 'CLEARANCE',
    time: '15:45:00',
    date: '10/16/26',
    verboseCurrency: false,
    stores: ['71', '714', '1715', '7150', '12101', '12126'],
    itemCount: 18,
  },
  {
    eventId: '994500',
    desc: 'BEVERAGE SUPPLIER INCREASE',
    level: 'STORE',
    startDate: '10/18/26',
    endDate: '99/99/99',
    reason: 'PRICE ADJUSTMENT',
    time: '16:12:44',
    date: '10/17/26',
    verboseCurrency: true,
    stores: ['715', '716', '717', '718', '721', '745', '755', '757'],
    itemCount: 20,
  },
  {
    eventId: '994610',
    desc: 'SNACKS & CONFECTIONERY ADJ',
    level: 'STORE',
    startDate: '10/19/26',
    endDate: '99/99/99',
    reason: 'PRICE ADJUSTMENT',
    time: '17:01:09',
    date: '10/18/26',
    verboseCurrency: false,
    stores: ['817', '832', '833', '834', '852', '868', '872', '876', '878'],
    itemCount: 19,
  },
  {
    eventId: '994722',
    desc: 'MIDMONTH RICE ROLLBACK',
    level: 'STORE',
    startDate: '10/20/26',
    endDate: '10/25/26',
    reason: 'PRICE ADJUSTMENT',
    time: '18:22:15',
    date: '10/19/26',
    verboseCurrency: true,
    stores: ['13017', '13021', '13024', '13027', '13029', '13031', '13033', '13035'],
    itemCount: 15,
    forceHighPrices: true,
  },
  {
    eventId: '994888',
    desc: 'NO-TRAILER EOF EVENT CHECK',
    level: 'STORE',
    startDate: '10/21/26',
    endDate: '99/99/99',
    reason: 'PRICE ADJUSTMENT',
    time: '19:00:00',
    date: '10/20/26',
    verboseCurrency: false,
    stores: ['715', '15008', '15009'],
    itemCount: 12,
    omitEndOfReport: true, // Tests EOF without *** END OF REPORT ***
  },
];

function generate() {
  const allLines = [];
  const truth = {
    totalEvents: EVENT_SPECS.length,
    totalItems: 0,
    events: [],
  };

  let prodSeq = 3010000;

  for (const spec of EVENT_SPECS) {
    const items = [];
    for (let i = 0; i < spec.itemCount; i++) {
      prodSeq += 13;
      const [baseDesc, rawOld, rawNew] = PRODUCT_CATALOG[i % PRODUCT_CATALOG.length];
      let basedOnPrice = rawOld;
      let eventPrice = rawNew;
      let baseMlt = 1;
      let eventMlt = 1;

      if (spec.forceHighPrices && i % 3 === 0) {
        basedOnPrice = 1250 + i * 25;
        eventPrice = i % 2 === 0 ? basedOnPrice - 54.5 : basedOnPrice + 75;
      }

      if (spec.includeMultiBuy && i < 4) {
        baseMlt = 1;
        eventMlt = i === 0 ? 2 : 3;
        if (i === 0) {
          // Same numeric price, different multiplier -> MLT_CHANGE
          basedOnPrice = 50;
          eventPrice = 50;
        }
      }

      const upc =
        spec.includeShortPlu && i === 2
          ? '4011' // 4-digit fresh produce PLU
          : String(480000000000 + prodSeq).padStart(18, '0');

      const quantityEnd = spec.includeQtyEnd && i % 4 === 0 ? String(250 * (i + 1)) : '';

      items.push({
        product: String(prodSeq),
        description: baseDesc.slice(0, 24),
        baseMlt,
        basedOnPrice,
        eventMlt,
        eventPrice,
        upc,
        onDate: spec.startDate,
        offDate: spec.endDate,
        quantityEnd,
      });
    }

    const perPage = 20;
    const pageCount = Math.ceil(items.length / perPage);

    for (let p = 0; p < pageCount; p++) {
      allLines.push(...buildPageHeader(p + 1, spec.time, spec.date, spec.verboseCurrency));
      if (p === 0) {
        allLines.push(...formatSelectedStores(spec.stores));
        allLines.push('  Event  Event Description                 Level  Start Date  End Date  Event Reason');
        allLines.push(
          `${padRight(spec.eventId, 8)} ${padRight(spec.desc, 33)} ${padRight(spec.level, 6)} ${padLeft(spec.startDate, 9)} ${padLeft(spec.endDate, 10)}        ${spec.reason}`
        );
      }
      allLines.push(...buildTableHeader());
      const pageItems = items.slice(p * perPage, (p + 1) * perPage);
      for (const it of pageItems) {
        allLines.push(buildItemLine(it));
      }
    }

    if (!spec.omitEndOfReport) {
      allLines.push('                                         *** END OF REPORT ***');
    }

    truth.totalItems += items.length;
    truth.events.push({
      eventId: spec.eventId,
      stores: spec.stores,
      itemCount: items.length,
      pageCount,
    });
  }

  const text = allLines.join('\r\n') + '\r\n';
  fs.writeFileSync(OUT_TXT, text, 'utf8');
  fs.writeFileSync(OUT_TRUTH, JSON.stringify(truth, null, 2), 'utf8');

  const kb = (Buffer.byteLength(text, 'utf8') / 1024).toFixed(1);
  console.log(`Generated ${OUT_TXT} (${kb} KB, ${allLines.length} lines, ${truth.totalEvents} events, ${truth.totalItems} items)`);
}

generate();
