/**
 * RPT-PE01 Price Event Listing Parser & Store Filter
 * Pure, zero-dependency JavaScript (works in both Browser and Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PriceEventParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const END_OF_REPORT_RE = /\*{3}\s*END OF REPORT\s*\*{3}/i;
  const SELECTED_STORES_RE = /^\s*SELECTED STORES:\s*(.+)$/i;
  const TIME_RE = /Time-\s*([0-9:]+)/i;
  const DATE_RE = /Date:\s*([0-9/]+)/i;
  const PAGE_RE = /Page\s+(\d+)/i;
  const CURRENCY_RE = /Currency Code:\s*(.+?)(?=\s{2,}Price Book:|$)/i;
  const PRICE_BOOK_RE = /Price Book:\s*(.+)$/i;

  // Matches: 992601   REGULAR F&V PRICE UPDATE         STORE    9/11/26   99/99/99        PRICE ADJUSTMENT
  const EVENT_ROW_RE =
    /^\s*(\d{4,10})\s+(.+?)\s+(STORE|CHAIN|ZONE|ALL|GROUP|COMPANY|REGION|[A-Z]{3,12})\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(.*))?$/;

  // Matches item lines with decimal Based On and Event prices (with optional thousand commas)
  // and 4-to-22 digit UPC/PLU codes so numbers inside Descriptions (e.g. "CDO Reg Cooked Ham 2")
  // are preserved cleanly.
  const ITEM_ROW_RE =
    /^\s*(\d{4,10})\s+(.+?)\s+(\d+)\s+((?:\d{1,3}(?:,\d{3})+|\d+)\.\d+)\s+(\d+)\s+((?:\d{1,3}(?:,\d{3})+|\d+)\.\d+)\s+(\d{4,22})(?:\s+(\d{1,2}\/\d{1,2}\/\d{2,4}))?(?:\s+(\d{1,2}\/\d{1,2}\/\d{2,4}))?(?:\s+(.*))?$/;

  function parsePrice(raw) {
    return Number(String(raw).replace(/,/g, ''));
  }

  function normalizeStoreId(raw) {
    if (raw == null) return '';
    const cleaned = String(raw)
      .trim()
      .replace(/^(?:store|st|#)\s*/i, '')
      .trim();
    return cleaned;
  }

  function sortStoreIds(storeList) {
    return Array.from(new Set(storeList)).sort(function (a, b) {
      const na = Number(a);
      const nb = Number(b);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) {
        return na - nb;
      }
      return a.localeCompare(b);
    });
  }

  function classifyPriceChange(basedOnPrice, eventPrice, baseMlt, eventMlt) {
    const diff = Number((eventPrice - basedOnPrice).toFixed(4));
    const pctChange =
      basedOnPrice > 0 ? Number(((diff / basedOnPrice) * 100).toFixed(2)) : 0;

    let changeType = 'SAME';
    if (diff > 0) {
      changeType = 'UP';
    } else if (diff < 0) {
      changeType = 'DOWN';
    } else if (eventMlt !== baseMlt) {
      changeType = 'MLT_CHANGE';
    }

    return { diff, pctChange, changeType };
  }

  function isHeaderOrBoilerplateLine(line) {
    const t = line.trim();
    if (!t) return true;
    if (/^(?:RPT-[A-Z0-9]+|[A-Z]{2,5}\d{2,5})\b/i.test(t)) return true;
    if (/^PRICE EVENT LISTING/i.test(t)) return true;
    if (/^Currency Code:/i.test(t)) return true;
    if (/^SELECTED STORES:/i.test(t)) return true;
    if (/^Event\s+Event Description/i.test(t)) return true;
    if (/^-{3,}\s*Price\s*-{3,}/i.test(t)) return true;
    if (/^Product\s+Description/i.test(t)) return true;
    if (/^Price\s+Price\s+Quantity/i.test(t)) return true;
    if (END_OF_REPORT_RE.test(t)) return true;
    return false;
  }

  function parseReportBlock(blockLines, blockIndex, sourceFileName, warnings) {
    const eventObj = {
      blockIndex,
      sourceFileName,
      reportId: 'RPT-PE01',
      company: '',
      reportTime: '',
      reportDate: '',
      currencyCode: '',
      priceBook: '',
      pageCount: 0,
      selectedStores: [],
      appliesToAllStores: false,
      eventId: '',
      eventDescription: '',
      level: '',
      startDate: '',
      endDate: '',
      isPermanent: false,
      eventReason: '',
      items: [],
    };

    const storeSet = new Set();
    let sawEventHeader = false;
    let sawItemHeader = false;

    for (let i = 0; i < blockLines.length; i++) {
      const line = blockLines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (/^(?:RPT-[A-Z0-9]+|[A-Z]{2,5}\d{2,5})\b/i.test(trimmed)) {
        const idMatch = trimmed.match(/^((?:RPT-[A-Z0-9]+|[A-Z]{2,5}\d{2,5}))/i);
        if (idMatch) eventObj.reportId = idMatch[1].toUpperCase();

        const timeMatch = trimmed.match(TIME_RE);
        if (timeMatch && !eventObj.reportTime) eventObj.reportTime = timeMatch[1];

        const dateMatch = trimmed.match(DATE_RE);
        if (dateMatch && !eventObj.reportDate) eventObj.reportDate = dateMatch[1];

        if (!eventObj.company) {
          const between = trimmed
            .replace(/^(?:RPT-[A-Z0-9]+|[A-Z]{2,5}\d{2,5})\s+/i, '')
            .replace(/Time-.*$/i, '')
            .trim();
          if (between) eventObj.company = between;
        }
        continue;
      }

      if (/PRICE EVENT LISTING/i.test(trimmed)) {
        const pageMatch = trimmed.match(PAGE_RE);
        if (pageMatch) {
          eventObj.pageCount = Math.max(eventObj.pageCount, Number(pageMatch[1]));
        } else {
          eventObj.pageCount = Math.max(eventObj.pageCount, 1);
        }
        continue;
      }

      if (/^Currency Code:/i.test(trimmed)) {
        const curMatch = trimmed.match(CURRENCY_RE);
        if (curMatch && !eventObj.currencyCode) {
          eventObj.currencyCode = curMatch[1].trim();
        }
        const pbMatch = trimmed.match(PRICE_BOOK_RE);
        if (pbMatch && !eventObj.priceBook) {
          eventObj.priceBook = pbMatch[1].trim();
        }
        continue;
      }

      const storesMatch = line.match(SELECTED_STORES_RE);
      if (storesMatch) {
        const tokens = storesMatch[1].trim().split(/\s+/);
        for (let j = 0; j < tokens.length; j++) {
          const tok = tokens[j].trim();
          if (/^\d+$/.test(tok)) {
            storeSet.add(tok);
          }
        }
        continue;
      }

      if (/^Event\s+Event Description/i.test(trimmed)) {
        sawEventHeader = true;
        continue;
      }

      if (/^Product\s+Description/i.test(trimmed)) {
        sawItemHeader = true;
        continue;
      }

      if (isHeaderOrBoilerplateLine(line)) {
        continue;
      }

      // Try item row first (strict decimal price match prevents confusion with event rows)
      const itemMatch = line.match(ITEM_ROW_RE);
      if (itemMatch) {
        const product = itemMatch[1];
        const description = itemMatch[2].trim();
        const baseMlt = Number(itemMatch[3]);
        const basedOnPrice = parsePrice(itemMatch[4]);
        const eventMlt = Number(itemMatch[5]);
        const eventPrice = parsePrice(itemMatch[6]);
        const upc = itemMatch[7];
        const priceOnDate = itemMatch[8] || eventObj.startDate || '';
        const priceOffDate = itemMatch[9] || eventObj.endDate || '';
        const quantityEnd = (itemMatch[10] || '').trim();

        const { diff, pctChange, changeType } = classifyPriceChange(
          basedOnPrice,
          eventPrice,
          baseMlt,
          eventMlt
        );

        eventObj.items.push({
          itemKey: `${eventObj.eventId || blockIndex}:${product}:${upc}:${eventObj.items.length}`,
          product,
          description,
          baseMlt,
          basedOnPrice,
          eventMlt,
          eventPrice,
          diff,
          pctChange,
          changeType,
          upc,
          upcShort: upc.replace(/^0+/, '') || upc,
          priceOnDate,
          priceOffDate,
          quantityEnd,
        });
        continue;
      }

      // Try event metadata row
      if (!eventObj.eventId || sawEventHeader) {
        const evMatch = line.match(EVENT_ROW_RE);
        if (evMatch) {
          eventObj.eventId = evMatch[1];
          eventObj.eventDescription = evMatch[2].trim();
          eventObj.level = evMatch[3].trim().toUpperCase();
          eventObj.startDate = evMatch[4];
          eventObj.endDate = evMatch[5];
          eventObj.isPermanent =
            evMatch[5] === '99/99/99' || evMatch[5] === '99/99/9999';
          eventObj.eventReason = (evMatch[6] || '').trim();
          sawEventHeader = false;
          continue;
        }
      }

      // Diagnostic warning for any unparsed line that starts with a product-like number
      if (sawItemHeader && /^\d{4,10}\s+/.test(trimmed)) {
        warnings.push(
          `[${sourceFileName} · Block ${blockIndex + 1}] Unparsed item line: ${trimmed.slice(0, 90)}`
        );
      }
    }

    eventObj.selectedStores = sortStoreIds(Array.from(storeSet));
    eventObj.appliesToAllStores =
      eventObj.selectedStores.length === 0 &&
      eventObj.level !== '' &&
      eventObj.level !== 'STORE';

    if (eventObj.pageCount === 0 && (eventObj.eventId || eventObj.items.length > 0)) {
      eventObj.pageCount = 1;
    }

    // Re-key items now that eventId is guaranteed finalized
    for (let k = 0; k < eventObj.items.length; k++) {
      const it = eventObj.items[k];
      it.itemKey = `${eventObj.eventId || blockIndex}:${it.product}:${it.upc}:${k}`;
    }

    return eventObj;
  }

  function parsePriceEventText(rawText, sourceFileName) {
    const fileName = sourceFileName || 'report.txt';
    const normalized = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\f/g, '\n');

    const lines = normalized.split('\n');
    const blocks = [];
    let current = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (END_OF_REPORT_RE.test(line)) {
        if (current.some((l) => l.trim().length > 0)) {
          blocks.push(current);
        }
        current = [];
      } else {
        current.push(line);
      }
    }

    if (current.some((l) => l.trim().length > 0)) {
      blocks.push(current);
    }

    const events = [];
    const warnings = [];
    const allStoresSet = new Set();
    let totalItems = 0;

    for (let b = 0; b < blocks.length; b++) {
      const parsed = parseReportBlock(blocks[b], b, fileName, warnings);
      if (!parsed.eventId && parsed.items.length === 0 && parsed.selectedStores.length === 0) {
        continue;
      }
      events.push(parsed);
      totalItems += parsed.items.length;
      for (let s = 0; s < parsed.selectedStores.length; s++) {
        allStoresSet.add(parsed.selectedStores[s]);
      }
    }

    return {
      sourceFileName: fileName,
      events,
      allStores: sortStoreIds(Array.from(allStoresSet)),
      totalItems,
      warnings,
    };
  }

  function mergeParsedFiles(parsedFiles) {
    const events = [];
    const warnings = [];
    const storeSet = new Set();
    const sourceFiles = [];
    let totalItems = 0;

    for (let i = 0; i < parsedFiles.length; i++) {
      const pf = parsedFiles[i];
      if (!pf) continue;
      sourceFiles.push(pf.sourceFileName);
      for (let e = 0; e < pf.events.length; e++) {
        events.push(pf.events[e]);
      }
      for (let s = 0; s < pf.allStores.length; s++) {
        storeSet.add(pf.allStores[s]);
      }
      for (let w = 0; w < pf.warnings.length; w++) {
        warnings.push(pf.warnings[w]);
      }
      totalItems += pf.totalItems;
    }

    return {
      sourceFileName: sourceFiles.join(', '),
      sourceFiles,
      events,
      allStores: sortStoreIds(Array.from(storeSet)),
      totalItems,
      warnings,
    };
  }

  function filterByStore(parsedResult, rawStoreId) {
    const storeId = normalizeStoreId(rawStoreId);
    const matchedEvents = [];
    let totalItems = 0;
    let increases = 0;
    let decreases = 0;
    let unchanged = 0;
    let mltChanges = 0;
    let permanentEvents = 0;
    let promoEvents = 0;

    if (storeId && parsedResult && Array.isArray(parsedResult.events)) {
      for (let i = 0; i < parsedResult.events.length; i++) {
        const ev = parsedResult.events[i];
        const matches =
          ev.appliesToAllStores || ev.selectedStores.indexOf(storeId) !== -1;

        if (!matches) continue;

        matchedEvents.push(ev);
        if (ev.isPermanent) {
          permanentEvents++;
        } else {
          promoEvents++;
        }

        for (let j = 0; j < ev.items.length; j++) {
          const item = ev.items[j];
          totalItems++;
          if (item.changeType === 'UP') increases++;
          else if (item.changeType === 'DOWN') decreases++;
          else if (item.changeType === 'MLT_CHANGE') mltChanges++;
          else unchanged++;
        }
      }
    }

    return {
      storeId,
      isAffected: matchedEvents.length > 0,
      events: matchedEvents,
      summary: {
        eventCount: matchedEvents.length,
        totalItems,
        increases,
        decreases,
        unchanged,
        mltChanges,
        permanentEvents,
        promoEvents,
      },
    };
  }

  return {
    parsePriceEventText,
    mergeParsedFiles,
    filterByStore,
    normalizeStoreId,
    classifyPriceChange,
  };
});
