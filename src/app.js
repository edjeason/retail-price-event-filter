/**
 * RPT-PE01 Price Ledger — Offline UI Controller (Desktop + Mobile Floor + Print)
 */
(function () {
  'use strict';

  const STORAGE_STORE_KEY = 'price_ledger_default_store_id';
  const STORAGE_CHECKS_PREFIX = 'price_ledger_checks_';

  const ICONS = {
    up: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 11.5L11.5 4.5M6 4.5h5.5V10"/></svg>',
    down: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 4.5L11.5 11.5M11.5 6v5.5H6"/></svg>',
    same: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8"/></svg>',
    mlt: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h10M3 11h10M10 2.5L13 5l-3 2.5"/></svg>',
  };

  const state = {
    parsed: null,
    storeId: '',
    changeFilter: 'ALL', // ALL | CHANGED | UP | DOWN | SAME
    searchQuery: '',
    checkedKeys: {},
    toastTimer: null,
    toastActionHandler: null,
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMoney(num) {
    return Number(num).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function renderDeltaBadge(item) {
    if (item.changeType === 'UP') {
      return `<span class="badge badge-up">${ICONS.up}+${formatMoney(item.diff)}</span>`;
    }
    if (item.changeType === 'DOWN') {
      return `<span class="badge badge-down">${ICONS.down}${formatMoney(item.diff)}</span>`;
    }
    if (item.changeType === 'MLT_CHANGE') {
      return `<span class="badge badge-promo">${ICONS.mlt}${item.baseMlt}→${item.eventMlt}x</span>`;
    }
    return `<span class="badge badge-same">${ICONS.same}Same</span>`;
  }

  function getChecksStorageKey() {
    const fileTag = state.parsed ? state.parsed.sourceFileName : 'none';
    return `${STORAGE_CHECKS_PREFIX}${state.storeId}_${fileTag}`;
  }

  function loadCheckedState() {
    try {
      const raw = localStorage.getItem(getChecksStorageKey());
      state.checkedKeys = raw ? JSON.parse(raw) : {};
    } catch (_) {
      state.checkedKeys = {};
    }
  }

  function saveCheckedState() {
    try {
      localStorage.setItem(getChecksStorageKey(), JSON.stringify(state.checkedKeys));
    } catch (_) {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  function showToast(message, actionLabel, onAction) {
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    els.toastMsg.textContent = message;
    if (actionLabel && typeof onAction === 'function') {
      els.toastAction.textContent = actionLabel;
      els.toastAction.classList.remove('hidden');
      state.toastActionHandler = onAction;
    } else {
      els.toastAction.classList.add('hidden');
      state.toastActionHandler = null;
    }
    els.toast.classList.add('visible');
    state.toastTimer = setTimeout(hideToast, 4500);
  }

  function hideToast() {
    els.toast.classList.remove('visible');
    state.toastActionHandler = null;
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
  }

  function populateStoreDatalist(stores) {
    if (!els.storeList) return;
    els.storeList.innerHTML = stores
      .map((s) => `<option value="${escapeHtml(s)}"></option>`)
      .join('');
  }

  function handleParsedData(parsedResult) {
    state.parsed = parsedResult;
    populateStoreDatalist(parsedResult.allStores);

    els.dropzoneTitle.textContent = parsedResult.sourceFileName;
    els.dropzoneSub.textContent = `${parsedResult.events.length} event(s) · ${parsedResult.totalItems} items · ${parsedResult.allStores.length} stores indexed`;

    if (parsedResult.warnings.length > 0) {
      els.warningBox.classList.remove('hidden');
      els.warningBox.innerHTML =
        `<strong>Parser diagnostics (${parsedResult.warnings.length}):</strong><br>` +
        parsedResult.warnings.map(escapeHtml).join('<br>');
    } else {
      els.warningBox.classList.add('hidden');
      els.warningBox.textContent = '';
    }

    loadCheckedState();
    render();
  }

  function readFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const readers = files.map(
      (file) =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(window.PriceEventParser.parsePriceEventText(reader.result, file.name));
          reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
          reader.readAsText(file);
        })
    );

    Promise.all(readers)
      .then((results) => {
        const combined =
          results.length === 1
            ? results[0]
            : window.PriceEventParser.mergeParsedFiles(results);
        handleParsedData(combined);
        showToast(`Loaded  price-event file${files.length > 1 ? 's' : ''}`);
      })
      .catch((err) => {
        els.warningBox.classList.remove('hidden');
        els.warningBox.textContent = err.message || 'Failed to read file.';
      });
  }

  function itemMatchesFilters(item) {
    if (state.changeFilter === 'CHANGED' && item.changeType === 'SAME') return false;
    if (state.changeFilter === 'UP' && item.changeType !== 'UP') return false;
    if (state.changeFilter === 'DOWN' && item.changeType !== 'DOWN') return false;
    if (state.changeFilter === 'SAME' && item.changeType !== 'SAME') return false;

    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      const hay = `${item.product} ${item.description} ${item.upc}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function updatePrintHeader(filtered) {
    const printedAt = new Date().toLocaleString();
    const s = filtered.summary;

    els.printStoreBadge.textContent = `STORE ${filtered.storeId || '—'}`;
    els.printMetaRow.innerHTML = [
      `<span><strong>Source:</strong> ${escapeHtml(state.parsed ? state.parsed.sourceFileName : '—')}</span>`,
      `<span><strong>Events:</strong> ${s.eventCount}</span>`,
      `<span><strong>Items:</strong> ${s.totalItems} (+${s.increases} Up / -${s.decreases} Down / ${s.unchanged} Same)</span>`,
      `<span><strong>Printed:</strong> ${escapeHtml(printedAt)}</span>`,
    ].join('');
  }

  function renderLedgerSummary(filtered, checkedCount) {
    const s = filtered.summary;
    const changedTotal = s.increases + s.decreases + s.mltChanges;
    const pct = s.totalItems > 0 ? Math.round((checkedCount / s.totalItems) * 100) : 0;

    if (changedTotal > 0) {
      els.summaryFinding.textContent = `Store ${filtered.storeId}: ${changedTotal} shelf-tag price change${changedTotal === 1 ? '' : 's'} across ${s.eventCount} event${s.eventCount === 1 ? '' : 's'}`;
    } else {
      els.summaryFinding.textContent = `Store ${filtered.storeId}: ${s.totalItems} item${s.totalItems === 1 ? '' : 's'} listed with no net price changes`;
    }

    const parts = [];
    if (s.permanentEvents > 0) parts.push(`${s.permanentEvents} permanent`);
    if (s.promoEvents > 0) parts.push(`${s.promoEvents} promo`);
    els.summarySub.textContent = `${parts.join(' · ')} · ${s.increases} increase${s.increases === 1 ? '' : 's'}, ${s.decreases} decrease${s.decreases === 1 ? '' : 's'}, ${s.unchanged} unchanged`;

    els.progressFill.style.width = `${pct}%`;
    els.progressLabel.textContent = `${checkedCount}/${s.totalItems} verified (${pct}%)`;

    els.metricEvents.textContent = String(s.eventCount);
    els.metricTotal.textContent = String(s.totalItems);
    els.metricUp.textContent = String(s.increases);
    els.metricDown.textContent = String(s.decreases);
    els.metricSame.textContent = String(s.unchanged);

    // Keep pill counts reconciled with the exact same summary values
    els.countAll.textContent = String(s.totalItems);
    els.countChanged.textContent = String(changedTotal);
    els.countUp.textContent = String(s.increases);
    els.countDown.textContent = String(s.decreases);
    els.countSame.textContent = String(s.unchanged);
  }

  function updateMobileDock(filtered, checkedCount) {
    if (!filtered || !filtered.isAffected) {
      if (filtered && filtered.storeId) {
        els.mobileDock.classList.remove('hidden');
        els.mobileDockTitle.textContent = `Store ${filtered.storeId} · 0 changes`;
        els.mobileDockSub.textContent = 'Print confirmation slip if needed';
        els.mobilePrintBtn.disabled = false;
      } else {
        els.mobileDock.classList.add('hidden');
      }
      return;
    }

    const s = filtered.summary;
    els.mobileDock.classList.remove('hidden');
    els.mobileDockTitle.textContent = `${checkedCount} / ${s.totalItems} shelf tags checked`;
    els.mobileDockSub.textContent = `Store ${filtered.storeId} · ${s.increases} up, ${s.decreases} down`;
    els.mobilePrintBtn.disabled = false;
  }

  function renderEventTable(visibleItems) {
    const rowsHtml = visibleItems
      .map((item) => {
        const isChecked = Boolean(state.checkedKeys[item.itemKey]);
        const rowClass =
          (item.changeType === 'UP'
            ? 'row-up'
            : item.changeType === 'DOWN'
            ? 'row-down'
            : 'row-same') + (isChecked ? ' row-checked' : '');

        const mltNote = item.eventMlt !== 1 ? ` <small>(${item.eventMlt}x)</small>` : '';
        const effDates =
          item.priceOffDate && item.priceOffDate !== '99/99/99'
            ? `${item.priceOnDate} – ${item.priceOffDate}`
            : item.priceOnDate;

        return `
          <tr class="${rowClass}">
            <td class="col-check">
              <label class="check-hit">
                <input type="checkbox" class="item-checkbox" data-key="${escapeHtml(item.itemKey)}" ${isChecked ? 'checked' : ''} aria-label="Mark ${escapeHtml(item.description)} updated">
                <span class="print-box" aria-hidden="true"></span>
              </label>
            </td>
            <td class="col-code">${escapeHtml(item.product)}</td>
            <td><span class="item-desc">${escapeHtml(item.description)}</span>${mltNote}</td>
            <td class="col-code">${escapeHtml(item.upc)}</td>
            <td class="col-num price-old">${formatMoney(item.basedOnPrice)}</td>
            <td class="col-num price-new">${formatMoney(item.eventPrice)}</td>
            <td class="col-num">${renderDeltaBadge(item)}</td>
            <td class="col-code">${escapeHtml(effDates)}</td>
          </tr>`;
      })
      .join('');

    return `
      <div class="desktop-table-wrap">
        <table class="ledger-table">
          <thead>
            <tr>
              <th class="col-check">Done</th>
              <th>Product</th>
              <th>Description</th>
              <th>UPC</th>
              <th class="col-num">Old</th>
              <th class="col-num">New</th>
              <th class="col-num">Change</th>
              <th>Effective</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
  }

  function renderMobileCards(visibleItems) {
    const cardsHtml = visibleItems
      .map((item) => {
        const isChecked = Boolean(state.checkedKeys[item.itemKey]);
        const cardClass =
          'tag-card ' +
          (item.changeType === 'UP'
            ? 'row-up'
            : item.changeType === 'DOWN'
            ? 'row-down'
            : 'row-same') +
          (isChecked ? ' row-checked' : '');

        const oldPriceHtml =
          item.changeType === 'SAME'
            ? ''
            : `<span class="tag-old">${formatMoney(item.basedOnPrice)}</span>`;

        return `
          <div class="${cardClass}">
            <label class="tag-check-zone">
              <input type="checkbox" class="item-checkbox" data-key="${escapeHtml(item.itemKey)}" ${isChecked ? 'checked' : ''} aria-label="Mark ${escapeHtml(item.description)} updated">
            </label>
            <div class="tag-main">
              <div class="tag-desc">${escapeHtml(item.description)}</div>
              <div class="tag-codes">
                <span>SKU ${escapeHtml(item.product)}</span>
                <span>UPC ${escapeHtml(item.upcShort)}</span>
              </div>
            </div>
            <div class="tag-pricing">
              <div class="tag-price-line">
                ${oldPriceHtml}
                <span class="tag-new">${formatMoney(item.eventPrice)}</span>
              </div>
              ${renderDeltaBadge(item)}
            </div>
          </div>`;
      })
      .join('');

    return `<div class="mobile-card-list">${cardsHtml}</div>`;
  }

  function render() {
    const hasFile = Boolean(state.parsed);
    const cleanStore = window.PriceEventParser.normalizeStoreId(state.storeId);

    if (!hasFile) {
      els.ledgerSummary.classList.add('hidden');
      els.toolbar.classList.add('hidden');
      els.printBtn.disabled = true;
      els.printSignoff.classList.add('hidden');
      updateMobileDock(null, 0);
      els.resultsArea.innerHTML = `
        <div class="state-panel">
          <h2>Load a price-event report to begin</h2>
          <p>Drop a head-office <code>.txt</code> price event file above (or tap <strong>Load Sample</strong>) and enter your Store ID to isolate your store's shelf-tag updates.</p>
        </div>`;
      return;
    }

    if (!cleanStore) {
      els.ledgerSummary.classList.add('hidden');
      els.toolbar.classList.add('hidden');
      els.printBtn.disabled = true;
      els.printSignoff.classList.add('hidden');
      updateMobileDock(null, 0);
      els.resultsArea.innerHTML = `
        <div class="state-panel">
          <h2>Enter your Store ID</h2>
          <p>${state.parsed.events.length} event(s) and ${state.parsed.allStores.length} stores indexed from <strong>${escapeHtml(state.parsed.sourceFileName)}</strong>. Type your Store ID above (e.g. <code>715</code>, <code>832</code>, or <code>1234</code>).</p>
        </div>`;
      return;
    }

    const filtered = window.PriceEventParser.filterByStore(state.parsed, cleanStore);
    updatePrintHeader(filtered);
    els.printBtn.disabled = false;

    if (!filtered.isAffected) {
      els.ledgerSummary.classList.add('hidden');
      els.toolbar.classList.add('hidden');
      els.printSignoff.classList.remove('hidden');
      updateMobileDock(filtered, 0);
      els.resultsArea.innerHTML = `
        <div class="state-panel state-panel-ok">
          <h2>No price adjustments for Store ${escapeHtml(filtered.storeId)}</h2>
          <p>Store <strong>${escapeHtml(filtered.storeId)}</strong> does not appear in any <code>SELECTED STORES</code> block across ${state.parsed.events.length} event(s) in <strong>${escapeHtml(state.parsed.sourceFileName)}</strong>. No shelf-tag changes are required.</p>
        </div>`;
      return;
    }

    const checkedCount = filtered.events.reduce((acc, ev) => {
      return acc + ev.items.filter((it) => Boolean(state.checkedKeys[it.itemKey])).length;
    }, 0);

    els.ledgerSummary.classList.remove('hidden');
    els.toolbar.classList.remove('hidden');
    els.printSignoff.classList.remove('hidden');

    renderLedgerSummary(filtered, checkedCount);
    updateMobileDock(filtered, checkedCount);

    const blocks = filtered.events.map((ev) => {
      const visibleItems = ev.items.filter(itemMatchesFilters);
      if (visibleItems.length === 0) return '';

      const typeBadge = ev.isPermanent
        ? `<span class="badge badge-perm">Permanent · ${escapeHtml(ev.startDate)}</span>`
        : `<span class="badge badge-promo">Promo · ${escapeHtml(ev.startDate)} – ${escapeHtml(ev.endDate)}</span>`;

      const scopeBadge = ev.appliesToAllStores
        ? `<span class="badge badge-promo">All Stores (${escapeHtml(ev.level)})</span>`
        : '';

      return `
        <section class="event-section">
          <div class="event-head">
            <div class="event-head-main">
              <span class="event-code">${escapeHtml(ev.eventId || 'N/A')}</span>
              <span class="event-name">${escapeHtml(ev.eventDescription || 'Price Adjustment')}</span>
              ${typeBadge}
              ${scopeBadge}
            </div>
            <div class="event-head-meta">
              <span>${visibleItems.length}${visibleItems.length !== ev.items.length ? ' of ' + ev.items.length : ''} items</span>
              ${ev.reportDate ? `<span>Report ${escapeHtml(ev.reportDate)}</span>` : ''}
            </div>
          </div>
          ${renderEventTable(visibleItems)}
          ${renderMobileCards(visibleItems)}
        </section>`;
    });

    const html = blocks.filter(Boolean).join('');
    if (!html) {
      els.resultsArea.innerHTML = `
        <div class="state-panel">
          <h2>No matching items</h2>
          <p>No items match the current filter or search term. Switch back to <strong>All</strong> or clear the search box.</p>
        </div>`;
    } else {
      els.resultsArea.innerHTML = html;
    }
  }

  function handleResetChecks() {
    const previous = Object.assign({}, state.checkedKeys);
    if (Object.keys(previous).length === 0) {
      showToast('No checked items to clear');
      return;
    }
    state.checkedKeys = {};
    saveCheckedState();
    render();
    showToast('Cleared shelf-tag checks', 'Undo', () => {
      state.checkedKeys = previous;
      saveCheckedState();
      hideToast();
      render();
    });
  }

  function init() {
    els.dropzone = $('dropzone');
    els.dropzoneTitle = $('dropzoneTitle');
    els.dropzoneSub = $('dropzoneSub');
    els.fileInput = $('fileInput');
    els.storeInput = $('storeInput');
    els.storeList = $('storeList');
    els.sampleSelect = $('sampleSelect');
    els.printBtn = $('printBtn');
    els.mobilePrintBtn = $('mobilePrintBtn');
    els.resetChecksBtn = $('resetChecksBtn');
    els.warningBox = $('warningBox');
    els.ledgerSummary = $('ledgerSummary');
    els.summaryFinding = $('summaryFinding');
    els.summarySub = $('summarySub');
    els.progressFill = $('progressFill');
    els.progressLabel = $('progressLabel');
    els.metricEvents = $('metricEvents');
    els.metricTotal = $('metricTotal');
    els.metricUp = $('metricUp');
    els.metricDown = $('metricDown');
    els.metricSame = $('metricSame');
    els.countAll = $('countAll');
    els.countChanged = $('countChanged');
    els.countUp = $('countUp');
    els.countDown = $('countDown');
    els.countSame = $('countSame');
    els.toolbar = $('toolbar');
    els.searchInput = $('searchInput');
    els.resultsArea = $('resultsArea');
    els.printStoreBadge = $('printStoreBadge');
    els.printMetaRow = $('printMetaRow');
    els.printSignoff = $('printSignoff');
    els.mobileDock = $('mobileDock');
    els.mobileDockTitle = $('mobileDockTitle');
    els.mobileDockSub = $('mobileDockSub');
    els.toast = $('toast');
    els.toastMsg = $('toastMsg');
    els.toastAction = $('toastAction');

    try {
      const savedStore = localStorage.getItem(STORAGE_STORE_KEY);
      if (savedStore) {
        state.storeId = savedStore;
        els.storeInput.value = savedStore;
      }
    } catch (_) {
      // Ignore
    }

    // File upload interactions
    els.dropzone.addEventListener('click', () => els.fileInput.click());
    els.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInput.click();
      }
    });
    els.fileInput.addEventListener('change', (e) => {
      readFiles(e.target.files);
      e.target.value = '';
    });
    els.dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.dropzone.classList.add('dragover');
    });
    els.dropzone.addEventListener('dragleave', () => {
      els.dropzone.classList.remove('dragover');
    });
    els.dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      els.dropzone.classList.remove('dragover');
      readFiles(e.dataTransfer.files);
    });

    // Store ID input
    els.storeInput.addEventListener('input', (e) => {
      state.storeId = e.target.value;
      try {
        localStorage.setItem(STORAGE_STORE_KEY, state.storeId.trim());
      } catch (_) {
        // Ignore
      }
      loadCheckedState();
      render();
    });

    // Filter pills
    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-filter]').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        state.changeFilter = btn.getAttribute('data-filter') || 'ALL';
        render();
      });
    });

    // Search
    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      render();
    });

    // Checklist toggles (delegated across desktop table + mobile cards)
    els.resultsArea.addEventListener('change', (e) => {
      if (e.target && e.target.classList.contains('item-checkbox')) {
        const key = e.target.getAttribute('data-key');
        if (key) {
          if (e.target.checked) {
            state.checkedKeys[key] = true;
          } else {
            delete state.checkedKeys[key];
          }
          saveCheckedState();
          render();
        }
      }
    });

    els.resetChecksBtn.addEventListener('click', handleResetChecks);
    els.toastAction.addEventListener('click', () => {
      if (typeof state.toastActionHandler === 'function') {
        state.toastActionHandler();
      }
    });

    const triggerPrint = () => window.print();
    els.printBtn.addEventListener('click', triggerPrint);
    els.mobilePrintBtn.addEventListener('click', triggerPrint);

    els.sampleSelect.addEventListener('change', (e) => {
      const key = e.target.value;
      if (!key || !window.__PRICE_EVENT_SAMPLES__ || !window.__PRICE_EVENT_SAMPLES__[key]) return;
      const sample = window.__PRICE_EVENT_SAMPLES__[key];
      const parsed = window.PriceEventParser.parsePriceEventText(sample.text, sample.fileName);
      if (!state.storeId) {
        state.storeId = '715';
        els.storeInput.value = '715';
      }
      handleParsedData(parsed);
      showToast(`Loaded ${sample.label}`);
      e.target.value = '';
    });

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
