import { supabase } from './supabaseClient.js';

// RLS (auth.uid() = user_id) scopes every query below to the signed-in user
// automatically — no explicit user_id filter needed or even possible from here.

function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysAgoDateOnly(days) {
  return daysAgoISO(days).slice(0, 10);
}

async function fetchDailyMetric(sampleType, rangeDays) {
  const { data, error } = await supabase
    .from('health_daily_metrics')
    .select('metric_date, total, avg, min, max, unit')
    .eq('sample_type', sampleType)
    .gte('metric_date', daysAgoDateOnly(rangeDays))
    .order('metric_date', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// Verified literal sample_type strings written by DashboardViewModel.swift —
// snake_case, not raw HealthKit identifiers.
export const fetchSteps = (rangeDays) => fetchDailyMetric('steps', rangeDays);
export const fetchHeartRate = (rangeDays) => fetchDailyMetric('resting_heart_rate', rangeDays);
export const fetchWeight = (rangeDays) => fetchDailyMetric('weight', rangeDays);

export async function fetchGymSessions(rangeDays) {
  const { data, error } = await supabase
    .from('gym_sessions')
    .select('session_date, duration_min, name')
    .gte('session_date', daysAgoISO(rangeDays))
    .order('session_date', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function fetchActivities(rangeDays) {
  const { data, error } = await supabase
    .from('zwift_activity_summary')
    .select('activity_ts, distance_m, activity_type')
    .gte('activity_ts', daysAgoISO(rangeDays))
    .order('activity_ts', { ascending: true });
  if (error) throw error;
  return data ?? [];
}
