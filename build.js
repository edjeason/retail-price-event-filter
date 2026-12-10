/**
 * Zero-dependency bundler that compiles src/ + sample fixture into a single
 * self-contained offline HTML file at dist/retail-price-filter.html.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, 'retail-price-filter.html');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function build() {
  const styles = readText('src/styles.css');
  const parserJs = readText('src/parser.js');
  const appJs = readText('src/app.js');
  const sampleTxt = readText('samples/sample-price-events.txt');
  const stressTxt = readText('samples/stress-test-price-events.txt');

  const safeSamplesJson = JSON.stringify({
    standard: {
      fileName: 'sample-price-events.txt',
      label: 'Quick Sample (3 events · 29 items)',
      text: sampleTxt,
    },
    stress: {
      fileName: 'stress-test-price-events.txt',
      label: 'Stress Test (12 events · 282 items)',
      text: stressTxt,
    },
  }).replace(/<\/script>/gi, '<\\/script>');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#f7f6f2">
  <meta name="color-scheme" content="light">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <title>Retail Price Ledger — Offline Store Checklist</title>
  <style>
${styles}
  </style>
</head>
<body>
  <!-- Sticky App Header -->
  <header class="app-header no-print">
    <div class="app-header-inner">
      <div class="brand">
        <!-- Authored RPT-PE01 Price-Tag Ledger Mark -->
        <svg class="brand-mark" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9.4a2.5 2.5 0 0 1 1.77.73l8.6 8.6a2.5 2.5 0 0 1 0 3.54l-9.4 9.4a2.5 2.5 0 0 1-3.54 0l-8.6-8.6A2.5 2.5 0 0 1 5 16.9V7.5Z"/>
          <circle cx="11" cy="11" r="1.5" fill="currentColor" stroke="none"/>
          <path d="M13.5 18.5l5-5"/>
        </svg>
        <div class="brand-copy">
          <h1 class="brand-title">
            Retail Price Ledger
            <span class="offline-tag"><span class="offline-dot"></span>Offline</span>
          </h1>
          <p class="brand-sub">ACC Supermarket store filter &amp; shelf-tag checklist</p>
        </div>
      </div>

      <div class="header-actions">
        <select id="sampleSelect" class="sample-select" aria-label="Load demo sample">
          <option value="">Load Sample…</option>
          <option value="standard">Quick Sample (29 items)</option>
          <option value="stress">Stress Test (282 items)</option>
        </select>
        <button type="button" id="printBtn" class="btn btn-primary btn-print-desktop" disabled>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 7V3h8v4M6 15H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/>
            <rect x="6" y="12" width="8" height="5" rx="1"/>
          </svg>
          Print / Save PDF
        </button>
      </div>
    </div>
  </header>

  <main class="app-main">
    <!-- Print-Only Header -->
    <header class="print-only print-header">
      <div class="print-header-top">
        <div>
          <h1>Shelf-Tag Price Update Checklist </h1>
          <div id="printMetaRow" class="print-meta-row"></div>
        </div>
        <div id="printStoreBadge" class="print-store-badge">STORE —</div>
      </div>
    </header>

    <!-- Intake Strip: File Drop + Store ID -->
    <section class="intake-strip no-print" aria-label="Report input and store filter">
      <div class="intake-pane">
        <div class="field-label">
          <span>Price Event Report File</span>
          <span>Local only · never uploaded</span>
        </div>
        <div id="dropzone" class="dropzone" role="button" tabindex="0" aria-label="Choose RPT-PE01 text file">
          <div class="dropzone-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5"/>
              <path d="M3.5 13.5v1.75A1.75 1.75 0 0 0 5.25 17h9.5a1.75 1.75 0 0 0 1.75-1.75V13.5"/>
            </svg>
          </div>
          <div class="dropzone-text">
            <p id="dropzoneTitle" class="dropzone-title">Select or drop ERP price-event .txt file(s)</p>
            <p id="dropzoneSub" class="dropzone-sub">Supports concatenated reports &amp; multi-page events</p>
          </div>
          <input id="fileInput" type="file" accept=".txt,.rpt,.prn,.log,text/plain" multiple class="hidden">
        </div>
      </div>

      <div class="intake-pane">
        <label for="storeInput" class="field-label">
          <span>Store ID</span>
          <span>Exact match</span>
        </label>
        <div class="store-input-wrap">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 8l1.2-4h11.6L17 8M4 8v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8"/>
            <path d="M8 17v-5h4v5"/>
          </svg>
          <input
            id="storeInput"
            type="text"
            inputmode="numeric"
            enterkeyhint="done"
            autocapitalize="none"
            autocorrect="off"
            autocomplete="off"
            list="storeList"
            class="input store-input"
            placeholder="e.g. 715, 832, 1234"
          >
          <datalist id="storeList"></datalist>
        </div>
        <p class="helper-line">Saved automatically on this device for daily runs.</p>
      </div>
    </section>

    <!-- Parser Diagnostics -->
    <div id="warningBox" class="warning-box no-print hidden" role="status"></div>

    <!-- Unified Ledger Summary Strip -->
    <section id="ledgerSummary" class="ledger-summary no-print hidden" aria-label="Store adjustment summary">
      <div class="summary-headline-row">
        <div>
          <h2 id="summaryFinding" class="summary-finding"></h2>
          <p id="summarySub" class="summary-sub"></p>
        </div>
        <div class="progress-inline">
          <div class="progress-track" aria-hidden="true">
            <div id="progressFill" class="progress-fill"></div>
          </div>
          <span id="progressLabel" class="progress-label">0/0 verified</span>
        </div>
      </div>
      <div class="metric-strip">
        <div class="metric-cell">
          <div class="metric-label">Events</div>
          <div id="metricEvents" class="metric-value">0</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Total Items</div>
          <div id="metricTotal" class="metric-value">0</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Price Increases</div>
          <div id="metricUp" class="metric-value metric-up">0</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Price Decreases</div>
          <div id="metricDown" class="metric-value metric-down">0</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Unchanged</div>
          <div id="metricSame" class="metric-value metric-same">0</div>
        </div>
      </div>
    </section>

    <!-- Filter Rail & Search -->
    <section id="toolbar" class="toolbar no-print hidden" aria-label="Filter and search items">
      <div class="pill-rail" role="group" aria-label="Filter by price change">
        <button type="button" class="pill-btn active" data-filter="ALL" aria-pressed="true">
          All <span id="countAll" class="pill-count">0</span>
        </button>
        <button type="button" class="pill-btn" data-filter="CHANGED" aria-pressed="false">
          Changed <span id="countChanged" class="pill-count">0</span>
        </button>
        <button type="button" class="pill-btn" data-filter="UP" aria-pressed="false">
          Up <span id="countUp" class="pill-count">0</span>
        </button>
        <button type="button" class="pill-btn" data-filter="DOWN" aria-pressed="false">
          Down <span id="countDown" class="pill-count">0</span>
        </button>
        <button type="button" class="pill-btn" data-filter="SAME" aria-pressed="false">
          Same <span id="countSame" class="pill-count">0</span>
        </button>
      </div>

      <div class="toolbar-right">
        <div class="search-wrap">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5"/>
            <path d="M13.5 13.5L17 17"/>
          </svg>
          <input
            id="searchInput"
            type="search"
            enterkeyhint="search"
            autocapitalize="none"
            autocorrect="off"
            class="input search-input"
            placeholder="Search SKU, item, UPC..."
          >
        </div>
        <button type="button" id="resetChecksBtn" class="btn btn-ghost">Reset</button>
      </div>
    </section>

    <!-- Main Checklist Output -->
    <div id="resultsArea"></div>

    <!-- Print-Only Sign-Off Block -->
    <footer id="printSignoff" class="print-only print-signoff hidden">
      <div class="sign-line">Shelf Tags Updated By (Signature &amp; Name)</div>
      <div class="sign-line">Verified By Supervisor / Manager</div>
      <div class="sign-line">Date &amp; Time Completed</div>
    </footer>
  </main>

  <!-- Mobile Sticky Bottom Thumb Bar -->
  <div id="mobileDock" class="mobile-dock no-print hidden" aria-label="Floor progress and print">
    <div class="mobile-dock-status">
      <div id="mobileDockTitle" class="mobile-dock-title">0 / 0 checked</div>
      <div id="mobileDockSub" class="mobile-dock-sub">Ready</div>
    </div>
    <button type="button" id="mobilePrintBtn" class="btn btn-primary" disabled>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 7V3h8v4M6 15H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/>
        <rect x="6" y="12" width="8" height="5" rx="1"/>
      </svg>
      Print / PDF
    </button>
  </div>

  <!-- Interruptible Feedback Toast -->
  <div id="toast" class="toast no-print" role="status" aria-live="polite">
    <span id="toastMsg"></span>
    <button type="button" id="toastAction" class="toast-action hidden"></button>
  </div>

  <script>
window.__PRICE_EVENT_SAMPLES__ = ${safeSamplesJson};
  </script>
  <script>
${parserJs}
  </script>
  <script>
${appJs}
  </script>
</body>
</html>
`;

  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built ${OUT_FILE} (${kb} KB)`);
}

build();
