import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ARTIFACTS_DIR = process.env.ARTIFACTS_DIR || 'artifacts';
const OUTPUT_DIR = process.env.OUTPUT_DIR || 'merged-reports';
const REPO = process.env.GITHUB_REPOSITORY || 'dpgpqa/Playwright-Template';
const BRANCH = process.env.GITHUB_REF_NAME || 'template-init';
const SHA = process.env.GITHUB_SHA || 'local00';
const SHORT_SHA = SHA.slice(0, 7);
const RUN_ID = process.env.GITHUB_RUN_ID || 'local';
const ACTOR = process.env.GITHUB_ACTOR || 'local';

const SUITES = [
  {
    id: 'smoke',
    name: 'Smoke Tests',
    subtitle: 'Flujos críticos UI',
    accent: '#10b981',
    icon: '<path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>',
  },
  {
    id: 'api',
    name: 'API Tests',
    subtitle: 'AutomationExercise + DummyJSON',
    accent: '#38bdf8',
    icon: '<path stroke-linecap="round" stroke-linejoin="round" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>',
  },
  {
    id: 'regression',
    name: 'Regression Tests',
    subtitle: 'Flujos E2E multi-navegador',
    accent: '#a78bfa',
    icon: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>',
  },
  {
    id: 'a11y',
    name: 'Accessibility (a11y)',
    subtitle: 'WCAG 2.1 AA con axe-core',
    accent: '#f472b6',
    icon: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197"/>',
  },
  {
    id: 'data-driven',
    name: 'Data-Driven Tests',
    subtitle: 'Matriz parametrizada de datos',
    accent: '#fb923c',
    icon: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4"/>',
  },
];

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function parsePlaywrightResults(suiteId) {
  const candidates = [
    path.join(ARTIFACTS_DIR, suiteId, 'reports', 'results.json'),
    path.join(ARTIFACTS_DIR, suiteId, 'results.json'),
  ];
  const data = candidates.map(readJsonSafe).find(Boolean);
  if (!data || !data.stats) {
    return { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0, durationMs: 0, hasData: false };
  }
  const passed = Number(data.stats.expected || 0);
  const failed = Number(data.stats.unexpected || 0);
  const skipped = Number(data.stats.skipped || 0);
  const flaky = Number(data.stats.flaky || 0);
  const durationMs = Number(data.stats.duration || 0);
  const total = passed + failed + skipped + flaky;
  return { total, passed, failed, skipped, flaky, durationMs, hasData: true };
}

function parseZapSummary() {
  const candidates = [
    path.join(ARTIFACTS_DIR, 'zap', 'report_json.json'),
    path.join(ARTIFACTS_DIR, 'zap', 'zap-report.json'),
  ];
  const data = candidates.map(readJsonSafe).find(Boolean);
  const counts = { high: 0, medium: 0, low: 0, info: 0, hasData: false };
  if (!data || !Array.isArray(data.site)) return counts;
  counts.hasData = true;
  for (const site of data.site) {
    for (const alert of site.alerts || []) {
      const code = String(alert.riskcode ?? '');
      if (code === '3') counts.high += 1;
      else if (code === '2') counts.medium += 1;
      else if (code === '1') counts.low += 1;
      else counts.info += 1;
    }
  }
  return counts;
}

function formatDuration(ms) {
  if (!ms || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const secs = ms / 1000;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  const mins = Math.floor(secs / 60);
  const rem = Math.round(secs % 60);
  return `${mins}m ${rem}s`;
}

const suiteStats = SUITES.map((s) => ({ ...s, stats: parsePlaywrightResults(s.id) }));
const zap = parseZapSummary();

const totals = suiteStats.reduce(
  (acc, item) => {
    acc.total += item.stats.total;
    acc.passed += item.stats.passed;
    acc.failed += item.stats.failed;
    acc.skipped += item.stats.skipped;
    acc.flaky += item.stats.flaky;
    acc.durationMs += item.stats.durationMs;
    return acc;
  },
  { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0, durationMs: 0 }
);

const executed = totals.passed + totals.failed + totals.flaky;
const passRate = executed > 0 ? ((totals.passed / executed) * 100).toFixed(1) : '100.0';
const allGreen = totals.failed === 0;
const updatedUtc = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const hasUnified = fs.existsSync(path.join(OUTPUT_DIR, 'unified', 'index.html'));

const suiteCardsHtml = suiteStats
  .map(({ id, name, subtitle, accent, icon, stats }) => {
    const suiteExec = stats.passed + stats.failed + stats.flaky;
    const pct = suiteExec > 0 ? Math.round((stats.passed / suiteExec) * 100) : 100;
    const isPass = stats.failed === 0;
    const badgeClass = isPass ? 'pill-pass' : 'pill-fail';
    const badgeText = stats.hasData
      ? `${stats.passed}/${stats.total} ${isPass ? 'PASS' : 'FAIL'}`
      : 'REPORT';
    const barColor = isPass ? '#10b981' : '#f43f5e';
    return `
      <a href="./${id}/index.html" class="card suite-card">
        <div class="suite-top">
          <div class="suite-id">
            <div class="suite-icon" style="color:${accent};background:${accent}1f">
              <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">${icon}</svg>
            </div>
            <div>
              <h3 class="suite-name">${name}</h3>
              <p class="suite-sub">${subtitle}</p>
            </div>
          </div>
          <span class="pill ${badgeClass}">${badgeText}</span>
        </div>
        <div class="suite-bottom">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${barColor}"></div></div>
          <div class="suite-meta">
            <span class="mono">${stats.hasData ? formatDuration(stats.durationMs) : 'HTML Report'}</span>
            <span class="cta-link">Abrir reporte &rarr;</span>
          </div>
        </div>
      </a>`;
  })
  .join('\n');

const zapBadgeClass = zap.high > 0 ? 'pill-fail' : 'pill-pass';
const zapBadgeText = zap.high > 0 ? `${zap.high} HIGH` : 'PASS';
const zapCardHtml = `
  <a href="./security/index.html" class="card suite-card">
    <div class="suite-top">
      <div class="suite-id">
        <div class="suite-icon" style="color:#f59e0b;background:rgba(245,158,11,0.14)">
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
        </div>
        <div>
          <h3 class="suite-name">Security (OWASP ZAP)</h3>
          <p class="suite-sub">DAST Baseline Scan</p>
        </div>
      </div>
      <span class="pill ${zapBadgeClass}">${zapBadgeText}</span>
    </div>
    <div class="suite-bottom">
      <div class="zap-tags">
        <span class="tag tag-high mono">${zap.high} High</span>
        <span class="tag tag-med mono">${zap.medium} Med</span>
        <span class="tag tag-low mono">${zap.low} Low</span>
      </div>
      <div class="suite-meta">
        <span class="mono">OWASP ZAP</span>
        <span class="cta-link">Abrir reporte &rarr;</span>
      </div>
    </div>
  </a>`;

const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Playwright Test &amp; Security Hub</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --surface-2: #1e293b;
      --border: rgba(148, 163, 184, 0.16);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --primary: #3b82f6;
      --success: #10b981;
      --warning: #f59e0b;
      --error: #f43f5e;
      --link: #60a5fa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif;
      background: radial-gradient(circle at top left, rgba(59,130,246,0.12), transparent 38%), var(--bg);
      color: var(--text);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    .container { max-width: 1140px; margin: 0 auto; padding: 28px 20px 48px; display: flex; flex-direction: column; gap: 24px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px;
    }
    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 24px;
    }
    .badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .pill-pass { background: rgba(16,185,129,0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.3); }
    .pill-fail { background: rgba(244,63,94,0.15); color: #fb7185; border: 1px solid rgba(244,63,94,0.3); }
    .pill-neutral { background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { margin: 6px 0 0; font-size: 13px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 8px; }
    .subtitle a { color: var(--link); text-decoration: none; }
    .subtitle a:hover { text-decoration: underline; }
    .btn-primary {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      border-radius: 12px;
      background: var(--primary);
      color: #fff;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      transition: opacity 0.15s ease, transform 0.15s ease;
    }
    .btn-primary:hover { opacity: 0.92; transform: translateY(-1px); }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 14px; }
    .kpi-card { position: relative; overflow: hidden; padding: 18px; }
    .kpi-label { font-size: 12px; color: var(--muted); margin: 0; font-weight: 500; }
    .kpi-val { font-size: 28px; font-weight: 700; margin: 6px 0 4px; letter-spacing: -0.02em; }
    .kpi-sub { font-size: 12px; color: var(--muted); margin: 0; }
    .kpi-bar { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; }
    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
    .section-head h2 { margin: 0; font-size: 15px; font-weight: 600; }
    .section-head span { font-size: 12px; color: var(--muted); }
    .suite-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 16px; }
    .suite-card {
      text-decoration: none;
      color: inherit;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18px;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }
    .suite-card:hover { border-color: rgba(59,130,246,0.55); transform: translateY(-2px); }
    .suite-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .suite-id { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .suite-icon { width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .suite-name { margin: 0; font-size: 15px; font-weight: 600; }
    .suite-sub { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
    .suite-bottom { display: flex; flex-direction: column; gap: 10px; }
    .progress-track { width: 100%; height: 6px; border-radius: 9999px; background: var(--surface-2); overflow: hidden; }
    .progress-fill { height: 100%; border-radius: 9999px; }
    .suite-meta { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--muted); }
    .cta-link { color: var(--link); font-weight: 600; }
    .zap-tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag { font-size: 11px; padding: 2px 8px; border-radius: 6px; font-weight: 600; }
    .tag-high { background: rgba(244,63,94,0.15); color: #fb7185; }
    .tag-med { background: rgba(245,158,11,0.15); color: #fbbf24; }
    .tag-low { background: var(--surface-2); color: var(--muted); }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px; font-size: 13px; }
    .meta-label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 2px; }
    .meta-val { font-weight: 600; overflow-wrap: anywhere; }
    .meta-val a { color: var(--link); text-decoration: none; }
    .meta-val a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <main class="container">
    <header class="card header">
      <div>
        <div class="badges">
          <span class="pill ${allGreen ? 'pill-pass' : 'pill-fail'}"><span class="dot"></span>${allGreen ? 'Pipeline Passing' : 'Failures Detected'}</span>
          <span class="pill pill-neutral">Playwright</span>
          <span class="pill pill-neutral">${BRANCH}</span>
        </div>
        <h1>Playwright Test &amp; Security Hub</h1>
        <p class="subtitle">
          <span>Run <a class="mono" href="https://github.com/${REPO}/actions/runs/${RUN_ID}">#${RUN_ID}</a></span>
          <span>&bull;</span>
          <span>Commit <a class="mono" href="https://github.com/${REPO}/commit/${SHA}">${SHORT_SHA}</a></span>
          <span>&bull;</span>
          <span>Actualizado: ${updatedUtc}</span>
        </p>
      </div>
      ${
        hasUnified
          ? `<a class="btn-primary" href="./unified/index.html">Reporte Unificado HTML &rarr;</a>`
          : `<a class="btn-primary" href="./smoke/index.html">Ver Smoke Report &rarr;</a>`
      }
    </header>

    <section class="kpi-grid" aria-label="Resumen de métricas">
      <div class="card kpi-card">
        <p class="kpi-label">Total Tests</p>
        <p class="kpi-val mono">${totals.total}</p>
        <p class="kpi-sub">${SUITES.length} suites activas</p>
        <div class="kpi-bar" style="background:#38bdf8"></div>
      </div>
      <div class="card kpi-card">
        <p class="kpi-label">Pass Rate</p>
        <p class="kpi-val mono" style="color:${allGreen ? '#34d399' : '#fb7185'}">${passRate}%</p>
        <p class="kpi-sub">${totals.passed} passed &middot; ${totals.skipped} skip</p>
        <div class="kpi-bar" style="background:${allGreen ? '#10b981' : '#f43f5e'}"></div>
      </div>
      <div class="card kpi-card">
        <p class="kpi-label">Fallidos</p>
        <p class="kpi-val mono" style="color:${totals.failed > 0 ? '#fb7185' : 'var(--text)'}">${totals.failed}</p>
        <p class="kpi-sub">${totals.flaky} flaky detectados</p>
        <div class="kpi-bar" style="background:${totals.failed > 0 ? '#f43f5e' : 'var(--surface-2)'}"></div>
      </div>
      <div class="card kpi-card">
        <p class="kpi-label">Duración Total</p>
        <p class="kpi-val mono">${formatDuration(totals.durationMs)}</p>
        <p class="kpi-sub">Ejecución CI</p>
        <div class="kpi-bar" style="background:#a78bfa"></div>
      </div>
      <div class="card kpi-card">
        <p class="kpi-label">ZAP Security</p>
        <p class="kpi-val mono" style="color:${zap.high > 0 ? '#fb7185' : '#34d399'}">${zap.high} High</p>
        <p class="kpi-sub">${zap.medium} Med &middot; ${zap.low} Low</p>
        <div class="kpi-bar" style="background:#f59e0b"></div>
      </div>
    </section>

    <section>
      <div class="section-head">
        <h2>Reportes por Suite</h2>
        <span>Métricas agregadas automáticamente desde CI</span>
      </div>
      <div class="suite-grid">
        ${suiteCardsHtml}
        ${zapCardHtml}
      </div>
    </section>

    <footer class="card meta-grid">
      <div>
        <span class="meta-label">Workflow Run</span>
        <span class="meta-val mono"><a href="https://github.com/${REPO}/actions/runs/${RUN_ID}">#${RUN_ID}</a></span>
      </div>
      <div>
        <span class="meta-label">Commit</span>
        <span class="meta-val mono"><a href="https://github.com/${REPO}/commit/${SHA}">${SHORT_SHA}</a></span>
      </div>
      <div>
        <span class="meta-label">Branch</span>
        <span class="meta-val mono">${BRANCH}</span>
      </div>
      <div>
        <span class="meta-label">Autor</span>
        <span class="meta-val">${ACTOR}</span>
      </div>
    </footer>
  </main>
</body>
</html>
`;

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), html, 'utf8');
console.log(`Generated ${path.join(OUTPUT_DIR, 'index.html')} (${totals.total} tests, ${passRate}% pass rate)`);
