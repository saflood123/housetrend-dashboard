import { signInWithApple, signOut, onAuthChange } from './auth.js';
import { fetchSteps, fetchHeartRate, fetchWeight, fetchGymSessions, fetchActivities } from './data.js';
import { renderLineChart, renderGymChart, renderActivityChart, renderTable } from './charts.js';

const signedOutEl = document.getElementById('signed-out');
const dashboardEl = document.getElementById('dashboard');
const signOutBtn = document.getElementById('sign-out');
const signInBtn = document.getElementById('sign-in-apple');
const authErrorEl = document.getElementById('auth-error');
const themeToggleBtn = document.getElementById('theme-toggle');
const rangeToggleEl = document.getElementById('range-toggle');

let rangeDays = 30;

// --- Theme: a real selectable state (persisted), not just auto prefers-color-scheme ---

function applyStoredTheme() {
  const stored = localStorage.getItem('theme');
  if (stored) document.documentElement.setAttribute('data-theme', stored);
}

themeToggleBtn.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme')
    || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  if (!dashboardEl.hidden) loadAndRenderAll(); // re-render with the new series colors
});

applyStoredTheme();

// --- View toggling ---

function showSignedOut() {
  signedOutEl.hidden = false;
  dashboardEl.hidden = true;
  signOutBtn.hidden = true;
}

function showDashboard() {
  signedOutEl.hidden = true;
  dashboardEl.hidden = false;
  signOutBtn.hidden = false;
}

// --- Sign in / out ---

signInBtn.addEventListener('click', async () => {
  authErrorEl.hidden = true;
  try {
    await signInWithApple();
  } catch (err) {
    authErrorEl.textContent = `Sign-in failed: ${err.message}`;
    authErrorEl.hidden = false;
  }
});

signOutBtn.addEventListener('click', async () => {
  await signOut();
});

// --- Range toggle ---

rangeToggleEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-range]');
  if (!btn) return;
  rangeToggleEl.querySelectorAll('button').forEach((b) => b.classList.remove('selected'));
  btn.classList.add('selected');
  rangeDays = Number(btn.dataset.range);
  loadAndRenderAll();
});

// --- Table-view toggles ---

document.querySelectorAll('.table-toggle').forEach((btn) => {
  btn.addEventListener('click', () => {
    const wrap = document.getElementById(`table-${btn.dataset.target}`);
    wrap.hidden = !wrap.hidden;
    btn.textContent = wrap.hidden ? 'View as table' : 'Hide table';
  });
});

// --- Data load + chart render ---

async function loadAndRenderAll() {
  try {
    const [steps, heartRate, weight, gym, activities] = await Promise.all([
      fetchSteps(rangeDays),
      fetchHeartRate(rangeDays),
      fetchWeight(rangeDays),
      fetchGymSessions(rangeDays),
      fetchActivities(rangeDays),
    ]);

    renderLineChart('chart-steps', steps, { valueKey: 'total' });
    renderTable('table-steps',
      [{ label: 'Date', value: (r) => r.metric_date }, { label: 'Steps', value: (r) => r.total }],
      steps);

    renderLineChart('chart-heart-rate', heartRate, { valueKey: 'avg', unit: 'bpm', zoom: true });
    renderTable('table-heart-rate',
      [{ label: 'Date', value: (r) => r.metric_date }, { label: 'Resting HR (bpm)', value: (r) => r.avg }],
      heartRate);

    // Supabase always stores weight in kg regardless of the iOS app's display
    // unit (that preference is local-only, not synced) — convert to lb here
    // to match how it's actually shown in the app.
    const KG_TO_LB = 2.2046226218;
    const toLb = (kg) => (kg == null ? kg : Math.round(kg * KG_TO_LB * 10) / 10);
    const weightLb = weight.map((r) => ({
      ...r,
      total: toLb(r.total),
      avg: toLb(r.avg),
      min: toLb(r.min),
      max: toLb(r.max),
    }));
    renderLineChart('chart-weight', weightLb, { valueKey: 'avg', unit: 'lb', zoom: true });
    renderTable('table-weight',
      [{ label: 'Date', value: (r) => r.metric_date }, { label: 'Weight (lb)', value: (r) => r.avg }],
      weightLb);

    renderGymChart('chart-gym', gym);
    renderTable('table-gym',
      [
        { label: 'Date', value: (r) => r.session_date.slice(0, 10) },
        { label: 'Session', value: (r) => r.name || 'Session' },
        { label: 'Duration (min)', value: (r) => r.duration_min },
      ],
      gym);

    renderActivityChart('chart-activity', activities);
    renderTable('table-activity',
      [
        { label: 'Date', value: (r) => r.activity_ts.slice(0, 10) },
        { label: 'Type', value: (r) => r.activity_type },
        { label: 'Distance (km)', value: (r) => (r.distance_m / 1000).toFixed(1) },
      ],
      activities);
  } catch (err) {
    console.error('Failed to load dashboard data:', err);
  }
}

// --- Auth state drives everything ---
//
// onAuthStateChange fires immediately with the current session on subscribe
// (including right after Supabase finishes processing the Apple redirect's
// URL hash), so it's the single source of truth — a separate initial
// getSession() call raced against it and could briefly show the wrong view
// right after landing back from Apple's sign-in.

onAuthChange((session) => {
  if (session) {
    showDashboard();
    loadAndRenderAll();
  } else {
    showSignedOut();
  }
});
