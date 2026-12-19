import { Chart } from 'https://esm.sh/chart.js@4/auto';

const instances = {};

function cssVar(name) {
  // Every --series-*/--text-*/etc. custom property is declared on .viz-root
  // (the <body> element), not <html> — custom properties only inherit
  // downward to descendants, never upward to ancestors, so reading from
  // document.documentElement here always returned an empty string. Canvas
  // silently falls back to black for an invalid/empty color, which is why
  // every chart's colors were actually just plain black this whole time.
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}

function withAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function destroy(canvasId) {
  if (instances[canvasId]) {
    instances[canvasId].destroy();
    delete instances[canvasId];
  }
}

function baseScales({ zoomMin, zoomMax } = {}) {
  const zoomed = zoomMin !== undefined && zoomMax !== undefined;
  return {
    x: {
      grid: { color: cssVar('--gridline'), drawTicks: false },
      ticks: { color: cssVar('--text-muted') },
      border: { color: cssVar('--axis-line') },
    },
    y: {
      beginAtZero: !zoomed,
      ...(zoomed ? { suggestedMin: zoomMin, suggestedMax: zoomMax } : {}),
      grid: { color: cssVar('--gridline'), drawTicks: false },
      ticks: { color: cssVar('--text-muted') },
      border: { color: cssVar('--axis-line') },
    },
  };
}

/** suggestedMin/Max padded ~12% beyond the data's own range, so the axis
 *  "zooms in" on where the values actually sit instead of always starting
 *  at 0 — a small day-to-day swing (e.g. weight within a few lb) stops
 *  looking like a flat line near the top of an otherwise-empty 0-N scale. */
function zoomRange(values) {
  const real = values.filter((v) => v != null);
  if (real.length < 2) return undefined;
  const min = Math.min(...real);
  const max = Math.max(...real);
  const pad = Math.max((max - min) * 0.12, (max - min === 0 ? max * 0.05 : 0));
  return { zoomMin: min - pad, zoomMax: max + pad };
}

/** Single-series line chart (steps / resting heart rate / weight). No legend —
 *  a lone series needs none; the card title already names it. Pass
 *  `zoom: true` for metrics with no meaningful "near zero" (heart rate,
 *  weight) — leave it off for metrics like steps where 0 is a real,
 *  comparably-scaled value worth keeping in view. */
export function renderLineChart(canvasId, points, { valueKey = 'avg', unit = '', zoom = false } = {}) {
  destroy(canvasId);
  const ctx = document.getElementById(canvasId);
  const values = points.map((p) => p[valueKey] ?? p.total ?? null);
  const range = zoom ? zoomRange(values) : undefined;

  instances[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: points.map((p) => p.metric_date),
      datasets: [{
        data: values,
        borderColor: cssVar('--series-1'),
        backgroundColor: cssVar('--series-1'),
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 6,
        pointBackgroundColor: cssVar('--series-1'),
        tension: 0.25,
        fill: false,
        spanGaps: true,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: (c) => `${c.parsed.y}${unit ? ' ' + unit : ''}`,
          },
        },
      },
      scales: baseScales(range),
    },
  });
}

/** Single combined line — total session count per day, regardless of type.
 *  Tooltip lists which session name(s) made up that day's count. */
export function renderGymChart(canvasId, sessions) {
  destroy(canvasId);
  const ctx = document.getElementById(canvasId);

  const byDate = new Map();
  for (const s of sessions) {
    const day = s.session_date.slice(0, 10);
    const entry = byDate.get(day) ?? { count: 0, names: [] };
    entry.count += 1;
    entry.names.push((s.name || '').trim() || 'Session');
    byDate.set(day, entry);
  }
  const days = [...byDate.keys()].sort();

  instances[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: days,
      datasets: [{
        data: days.map((d) => byDate.get(d).count),
        borderColor: cssVar('--series-1'),
        backgroundColor: cssVar('--series-1'),
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 6,
        pointBackgroundColor: cssVar('--series-1'),
        fill: false,
        tension: 0.25,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: (c) => {
              const entry = byDate.get(days[c.dataIndex]);
              return `${entry.count} session${entry.count === 1 ? '' : 's'}: ${entry.names.join(', ')}`;
            },
          },
        },
      },
      scales: {
        x: baseScales().x,
        y: { ...baseScales().y, ticks: { ...baseScales().y.ticks, stepSize: 1 } },
      },
    },
  });
}


/** Accessible table-view fallback shown alongside every chart (hidden by
 *  default, toggled via the "View as table" button). */
export function renderTable(containerId, columns, rows) {
  const el = document.getElementById(containerId);
  if (!rows.length) {
    el.innerHTML = '<p class="muted">No data in this range.</p>';
    return;
  }
  const thead = `<thead><tr>${columns.map((c) => `<th>${c.label}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${rows.map((row) =>
    `<tr>${columns.map((c) => `<td>${c.value(row) ?? '—'}</td>`).join('')}</tr>`
  ).join('')}</tbody>`;
  el.innerHTML = `<table>${thead}${tbody}</table>`;
}
