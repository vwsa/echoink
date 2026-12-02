/**
 * FSRS / Ebbinghaus-inspired Spaced Repetition Scheduler
 * Produces intuitive intervals (10m / 1d -> 3d -> 7d -> 15d -> 30d+)
 * and truthful previews for all 4 rating actions.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_MS = 60 * 1000;

export function computeNextSchedule(entry, rating, now = new Date()) {
  const currentInterval = Number(entry.intervalDays || 0);
  const currentEase = Number(entry.easeFactor || 2.3);
  const currentReps = Number(entry.reps || 0);
  const currentLapses = Number(entry.lapses || 0);

  let intervalDays = currentInterval;
  let easeFactor = currentEase;
  let reps = currentReps;
  let lapses = currentLapses;
  let dueAt;
  let mastery = entry.mastery || 'weak';

  if (rating === 'again') {
    lapses = currentLapses + 1;
    reps = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((currentEase - 0.2).toFixed(2)));
    dueAt = new Date(now.getTime() + 10 * MIN_MS).toISOString();
    mastery = 'weak';
  } else if (rating === 'hard') {
    reps = currentReps + 1;
    intervalDays = currentReps === 0 ? 1 : Math.max(1, Math.round(currentInterval * 1.2));
    easeFactor = Math.max(1.3, Number((currentEase - 0.15).toFixed(2)));
    dueAt = new Date(now.getTime() + intervalDays * DAY_MS).toISOString();
    mastery = intervalDays >= 14 ? 'mastered' : 'learning';
  } else if (rating === 'good') {
    reps = currentReps + 1;
    if (currentReps === 0) intervalDays = 1;
    else if (currentReps === 1) intervalDays = 3;
    else intervalDays = Math.max(currentInterval + 1, Math.round(currentInterval * currentEase));
    easeFactor = currentEase;
    dueAt = new Date(now.getTime() + intervalDays * DAY_MS).toISOString();
    mastery = intervalDays >= 14 ? 'mastered' : 'learning';
  } else {
    // easy
    reps = currentReps + 1;
    if (currentReps === 0) intervalDays = 4;
    else intervalDays = Math.max(4, Math.round(Math.max(1, currentInterval) * currentEase * 1.3));
    easeFactor = Math.min(3.0, Number((currentEase + 0.15).toFixed(2)));
    dueAt = new Date(now.getTime() + intervalDays * DAY_MS).toISOString();
    mastery = intervalDays >= 10 ? 'mastered' : 'learning';
  }

  return {
    intervalDays,
    easeFactor,
    reps,
    lapses,
    dueAt,
    mastery
  };
}

export function previewSchedules(entry) {
  const now = new Date();
  return {
    again: { label: '10 MIN', days: 0 },
    hard: formatDaysLabel(computeNextSchedule(entry, 'hard', now).intervalDays),
    good: formatDaysLabel(computeNextSchedule(entry, 'good', now).intervalDays),
    easy: formatDaysLabel(computeNextSchedule(entry, 'easy', now).intervalDays)
  };
}

function formatDaysLabel(days) {
  if (days <= 0) return { label: '10 MIN', days: 0 };
  if (days === 1) return { label: '1 DAY', days: 1 };
  return { label: `${days} DAYS`, days };
}

/**
 * Pick the next anti-inference quiz variant for an entry so the user
 * doesn't simply memorize a single fixed sentence.
 */
export function pickNextQuiz(entry) {
  const enabled = (entry.quizzes || []).filter(q => q.enabled !== false);
  const pool = enabled.length > 0 ? enabled : (entry.quizzes || []);
  if (pool.length === 0) {
    return {
      id: `fallback-${entry.id}`,
      enabled: true,
      type: 'rule_recall',
      typeName: '规则闪回',
      contextNote: '纯主动提取 · 无提示',
      prompt: `回忆并口述：为什么 “${entry.wrongSnippet}” 不够准确，应如何改写？`,
      modelAnswer: `${entry.fixedSnippet} — ${entry.ruleSummary}`
    };
  }
  if (pool.length === 1) return pool[0];
  const lastIdx = pool.findIndex(q => q.id === entry.lastQuizId);
  return pool[(lastIdx + 1) % pool.length];
}
