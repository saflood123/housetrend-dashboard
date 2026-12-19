import { Chart } from 'https://esm.sh/chart.js@4/auto';

const instances = {};

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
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

/** Stacked area chart — session count per day, broken down by session
 *  name/type (Legs, Arms, Push Day, ...). */
export function renderGymChart(canvasId, sessions) {
  destroy(canvasId);
  const ctx = document.getElementById(canvasId);

  // Stacked by session name/type (Legs, Arms, Push Day, ...) so you can see
  // *what* you did each day, not just that a session happened. Plots count
  // rather than duration_min, since that's often left at 0.
  const normalizedName = (s) => (s.name || '').trim() || 'Session';

  // Fixed category order: first-seen in the data, capped at 8 — the
  // categorical palette's 8 slots validate adjacent-pair contrast (stacks,
  // bars, lines) in both light and dark. A 9th+ distinct name folds into
  // "Other" rather than generating a new, unvalidated hue.
  const seen = [];
  for (const s of sessions) {
    const name = normalizedName(s);
    if (!seen.includes(name)) seen.push(name);
  }
  const categories = seen.slice(0, 8);
  const hasOther = seen.length > categories.length;
  const categoryFor = (s) => {
    const name = normalizedName(s);
    return categories.includes(name) ? name : 'Other';
  };

  const days = [...new Set(sessions.map((s) => s.session_date.slice(0, 10)))].sort();
  const allCategories = hasOther ? [...categories, 'Other'] : categories;

  const counts = new Map(allCategories.map((cat) => [cat, new Map(days.map((d) => [d, 0]))]));
  for (const s of sessions) {
    const day = s.session_date.slice(0, 10);
    const cat = categoryFor(s);
    counts.get(cat).set(day, counts.get(cat).get(day) + 1);
  }

  const datasets = allCategories.map((cat, i) => {
    const color = cat === 'Other' ? cssVar('--series-other') : cssVar(`--series-${i + 1}`);
    return {
      label: cat,
      data: days.map((d) => counts.get(cat).get(d)),
      borderColor: color,
      backgroundColor: withAlpha(color, 0.35),
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 6,
      pointBackgroundColor: color,
      fill: true,
      tension: 0.25,
    };
  });

  instances[canvasId] = new Chart(ctx, {
    type: 'line',
    data: { labels: days, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: datasets.length > 1,
          position: 'top',
          align: 'start',
          labels: { color: cssVar('--text-secondary'), boxWidth: 12, boxHeight: 12 },
        },
        tooltip: {
          mode: 'index',
          filter: (item) => item.raw > 0,
          callbacks: {
            label: (c) => `${c.dataset.label}: ${c.raw}`,
          },
        },
      },
      scales: {
        x: { ...baseScales().x, stacked: true },
        y: { ...baseScales().y, stacked: true, ticks: { ...baseScales().y.ticks, stepSize: 1 } },
      },
    },
  });
}

/** Two-series chart (running vs cycling distance) — legend shown since there
 *  are 2+ series; colors are the validated categorical slots 1 and 2. */
export function renderActivityChart(canvasId, activities) {
  destroy(canvasId);
  const ctx = document.getElementById(canvasId);

  const running = activities.filter((a) => a.activity_type === 'running');
  const cycling = activities.filter((a) => a.activity_type === 'cycling');
  const allDates = [...new Set(activities.map((a) => a.activity_ts.slice(0, 10)))].sort();

  const toSeries = (rows) => {
    const byDate = new Map(rows.map((r) => [r.activity_ts.slice(0, 10), r.distance_m / 1000]));
    return allDates.map((d) => byDate.get(d) ?? null);
  };

  instances[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: allDates,
      datasets: [
        {
          label: 'Running',
          data: toSeries(running),
          borderColor: cssVar('--series-1'),
          backgroundColor: cssVar('--series-1'),
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 6,
          spanGaps: true,
        },
        {
          label: 'Cycling',
          data: toSeries(cycling),
          borderColor: cssVar('--series-2'),
          backgroundColor: cssVar('--series-2'),
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 6,
          spanGaps: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'start',
          labels: { color: cssVar('--text-secondary'), boxWidth: 12, boxHeight: 12 },
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: (c) => `${c.dataset.label}: ${c.parsed.y?.toFixed(1)} km`,
          },
        },
      },
      scales: baseScales(),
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
