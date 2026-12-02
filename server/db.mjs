import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { getSeedData } from './seed.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'echoink.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS passages (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'CUSTOM',
    english_original TEXT NOT NULL,
    ai_chinese TEXT NOT NULL DEFAULT '',
    user_draft TEXT NOT NULL DEFAULT '',
    is_graded INTEGER NOT NULL DEFAULT 0,
    ielts_json TEXT,
    highlights_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    passage_id TEXT NOT NULL,
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    discovery_json TEXT,
    captured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS candidates (
    id TEXT PRIMARY KEY,
    passage_id TEXT,
    kind TEXT NOT NULL DEFAULT 'error',
    status TEXT NOT NULL DEFAULT 'pending',
    category TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '[]',
    recurrence_count INTEGER NOT NULL DEFAULT 1,
    rule_summary TEXT NOT NULL,
    wrong_snippet TEXT NOT NULL,
    fixed_snippet TEXT NOT NULL,
    user_sentence TEXT NOT NULL DEFAULT '',
    corrected_sentence TEXT NOT NULL DEFAULT '',
    explanation TEXT NOT NULL DEFAULT '',
    original_snippet TEXT NOT NULL DEFAULT '',
    original_alignment TEXT NOT NULL DEFAULT 'aligned',
    original_mode TEXT NOT NULL DEFAULT 'collapse',
    quizzes_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY,
    passage_id TEXT,
    source TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'error',
    category TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '[]',
    recurrence_count INTEGER NOT NULL DEFAULT 1,
    mastery TEXT NOT NULL DEFAULT 'weak',
    rule_summary TEXT NOT NULL,
    wrong_snippet TEXT NOT NULL,
    fixed_snippet TEXT NOT NULL,
    user_sentence TEXT NOT NULL DEFAULT '',
    corrected_sentence TEXT NOT NULL DEFAULT '',
    explanation TEXT NOT NULL DEFAULT '',
    original_snippet TEXT NOT NULL DEFAULT '',
    original_alignment TEXT NOT NULL DEFAULT 'aligned',
    original_mode TEXT NOT NULL DEFAULT 'collapse',
    quizzes_json TEXT NOT NULL DEFAULT '[]',
    last_quiz_id TEXT,
    interval_days REAL NOT NULL DEFAULT 1,
    ease_factor REAL NOT NULL DEFAULT 2.3,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    due_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_logs (
    id TEXT PRIMARY KEY,
    entry_id TEXT NOT NULL,
    quiz_id TEXT,
    rating TEXT NOT NULL,
    correct INTEGER NOT NULL DEFAULT 1,
    reviewed_at TEXT NOT NULL
  );
`);

function safeParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

// =========================================================
// SEED INITIAL DATA IF EMPTY
// =========================================================
function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM passages').get().c;
  if (count > 0) return;

  const { passages, chatMessages, candidates, entries } = getSeedData();

  const insertPassage = db.prepare(`
    INSERT INTO passages (id, title, level, english_original, ai_chinese, user_draft, is_graded, ielts_json, highlights_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of passages) {
    insertPassage.run(
      p.id, p.title, p.level, p.englishOriginal, p.aiChinese, p.userDraft,
      p.isGraded ? 1 : 0, p.ielts ? JSON.stringify(p.ielts) : null,
      JSON.stringify(p.highlights || []), p.createdAt, p.updatedAt
    );
  }

  const insertMsg = db.prepare(`
    INSERT INTO chat_messages (id, passage_id, role, text, discovery_json, captured, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const m of chatMessages) {
    insertMsg.run(
      m.id, m.passageId, m.role, m.text,
      m.discovery ? JSON.stringify(m.discovery) : null,
      m.captured ? 1 : 0, m.createdAt
    );
  }

  const insertCand = db.prepare(`
    INSERT INTO candidates (id, passage_id, kind, status, category, tags_json, recurrence_count, rule_summary, wrong_snippet, fixed_snippet, user_sentence, corrected_sentence, explanation, original_snippet, original_alignment, original_mode, quizzes_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of candidates) {
    insertCand.run(
      c.id, c.passageId, c.kind, c.status, c.category, JSON.stringify(c.tags),
      c.recurrenceCount, c.ruleSummary, c.wrongSnippet, c.fixedSnippet,
      c.userSentence, c.correctedSentence, c.explanation,
      c.originalSnippet, c.originalAlignment, c.originalMode,
      JSON.stringify(c.quizzes), c.createdAt
    );
  }

  const insertEntry = db.prepare(`
    INSERT INTO entries (id, passage_id, source, kind, category, tags_json, recurrence_count, mastery, rule_summary, wrong_snippet, fixed_snippet, user_sentence, corrected_sentence, explanation, original_snippet, original_alignment, original_mode, quizzes_json, last_quiz_id, interval_days, ease_factor, reps, lapses, due_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const e of entries) {
    insertEntry.run(
      e.id, e.passageId, e.source, e.kind, e.category, JSON.stringify(e.tags),
      e.recurrenceCount, e.mastery, e.ruleSummary, e.wrongSnippet, e.fixedSnippet,
      e.userSentence, e.correctedSentence, e.explanation,
      e.originalSnippet, e.originalAlignment, e.originalMode,
      JSON.stringify(e.quizzes), e.lastQuizId,
      e.intervalDays, e.easeFactor, e.reps, e.lapses, e.dueAt, e.createdAt, e.updatedAt
    );
  }
}

seedIfEmpty();

// =========================================================
// MAPPERS
// =========================================================
function mapPassage(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    level: row.level,
    englishOriginal: row.english_original,
    aiChinese: row.ai_chinese,
    userDraft: row.user_draft,
    isGraded: Boolean(row.is_graded),
    ielts: safeParse(row.ielts_json, null),
    highlights: safeParse(row.highlights_json, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapChat(row) {
  return {
    id: row.id,
    passageId: row.passage_id,
    role: row.role,
    text: row.text,
    discovery: safeParse(row.discovery_json, null),
    captured: Boolean(row.captured),
    createdAt: row.created_at
  };
}

function mapCandidate(row) {
  if (!row) return null;
  return {
    id: row.id,
    passageId: row.passage_id,
    kind: row.kind,
    status: row.status,
    category: row.category,
    tags: safeParse(row.tags_json, []),
    recurrenceCount: row.recurrence_count,
    ruleSummary: row.rule_summary,
    wrongSnippet: row.wrong_snippet,
    fixedSnippet: row.fixed_snippet,
    userSentence: row.user_sentence,
    correctedSentence: row.corrected_sentence,
    explanation: row.explanation,
    originalSnippet: row.original_snippet,
    originalAlignment: row.original_alignment,
    originalMode: row.original_mode,
    quizzes: safeParse(row.quizzes_json, []),
    createdAt: row.created_at
  };
}

function mapEntry(row) {
  if (!row) return null;
  return {
    id: row.id,
    passageId: row.passage_id,
    source: row.source,
    kind: row.kind,
    category: row.category,
    tags: safeParse(row.tags_json, []),
    recurrenceCount: row.recurrence_count,
    mastery: row.mastery,
    ruleSummary: row.rule_summary,
    wrongSnippet: row.wrong_snippet,
    fixedSnippet: row.fixed_snippet,
    userSentence: row.user_sentence,
    correctedSentence: row.corrected_sentence,
    explanation: row.explanation,
    originalSnippet: row.original_snippet,
    originalAlignment: row.original_alignment,
    originalMode: row.original_mode,
    quizzes: safeParse(row.quizzes_json, []),
    lastQuizId: row.last_quiz_id,
    intervalDays: row.interval_days,
    easeFactor: row.ease_factor,
    reps: row.reps,
    lapses: row.lapses,
    dueAt: row.due_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// =========================================================
// REPOSITORY METHODS
// =========================================================
export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    provider: map.provider || 'openai', // 'openai' | 'gemini'
    openaiBaseUrl: map.openaiBaseUrl || 'https://api.openai.com/v1',
    openaiApiKey: map.openaiApiKey || '',
    openaiModel: map.openaiModel || 'gpt-4o-mini',
    geminiApiKey: map.geminiApiKey || '',
    geminiModel: map.geminiModel || 'gemini-2.5-flash'
  };
}

export function saveSettings(patch) {
  const current = getSettings();
  const merged = { ...current, ...patch };
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(merged)) {
    stmt.run(k, String(v ?? ''));
  }
  return getSettings();
}

export function listPassages() {
  return db.prepare('SELECT * FROM passages ORDER BY updated_at DESC').all().map(mapPassage);
}

export function getPassage(id) {
  return mapPassage(db.prepare('SELECT * FROM passages WHERE id = ?').get(id));
}

export function createPassage({ id, title, level, englishOriginal, aiChinese = '' }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO passages (id, title, level, english_original, ai_chinese, user_draft, is_graded, ielts_json, highlights_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, '', 0, NULL, '[]', ?, ?)
  `).run(id, title, level || 'CUSTOM', englishOriginal, aiChinese, now, now);
  return getPassage(id);
}

export function updatePassage(id, patch) {
  const existing = getPassage(id);
  if (!existing) return null;
  const next = { ...existing, ...patch, updatedAt: new Date().toISOString() };
  db.prepare(`
    UPDATE passages
    SET title = ?, level = ?, english_original = ?, ai_chinese = ?, user_draft = ?, is_graded = ?, ielts_json = ?, highlights_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    next.title, next.level, next.englishOriginal, next.aiChinese, next.userDraft,
    next.isGraded ? 1 : 0, next.ielts ? JSON.stringify(next.ielts) : null,
    JSON.stringify(next.highlights || []), next.updatedAt, id
  );
  return getPassage(id);
}

export function deletePassage(id) {
  db.prepare('DELETE FROM chat_messages WHERE passage_id = ?').run(id);
  db.prepare('DELETE FROM passages WHERE id = ?').run(id);
}

export function listChatMessages(passageId) {
  return db.prepare('SELECT * FROM chat_messages WHERE passage_id = ? ORDER BY created_at ASC').all(passageId).map(mapChat);
}

export function insertChatMessage(msg) {
  const now = msg.createdAt || new Date().toISOString();
  db.prepare(`
    INSERT INTO chat_messages (id, passage_id, role, text, discovery_json, captured, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    msg.id, msg.passageId, msg.role, msg.text,
    msg.discovery ? JSON.stringify(msg.discovery) : null,
    msg.captured ? 1 : 0, now
  );
  return mapChat(db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msg.id));
}

export function markMessageCaptured(msgId) {
  db.prepare('UPDATE chat_messages SET captured = 1 WHERE id = ?').run(msgId);
}

export function listCandidates() {
  return db.prepare('SELECT * FROM candidates ORDER BY created_at DESC').all().map(mapCandidate);
}

export function getCandidate(id) {
  return mapCandidate(db.prepare('SELECT * FROM candidates WHERE id = ?').get(id));
}

export function insertCandidate(c) {
  const now = c.createdAt || new Date().toISOString();
  db.prepare(`
    INSERT INTO candidates (id, passage_id, kind, status, category, tags_json, recurrence_count, rule_summary, wrong_snippet, fixed_snippet, user_sentence, corrected_sentence, explanation, original_snippet, original_alignment, original_mode, quizzes_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    c.id, c.passageId || null, c.kind || 'error', c.status || 'pending',
    c.category || 'lexis', JSON.stringify(c.tags || []), c.recurrenceCount || 1,
    c.ruleSummary || '', c.wrongSnippet || '', c.fixedSnippet || '',
    c.userSentence || '', c.correctedSentence || '', c.explanation || '',
    c.originalSnippet || '', c.originalAlignment || 'aligned', c.originalMode || 'collapse',
    JSON.stringify(c.quizzes || []), now
  );
  return getCandidate(c.id);
}

export function updateCandidate(id, patch) {
  const existing = getCandidate(id);
  if (!existing) return null;
  const next = { ...existing, ...patch };
  db.prepare(`
    UPDATE candidates
    SET kind = ?, status = ?, category = ?, tags_json = ?, recurrence_count = ?, rule_summary = ?, wrong_snippet = ?, fixed_snippet = ?, user_sentence = ?, corrected_sentence = ?, explanation = ?, original_snippet = ?, original_alignment = ?, original_mode = ?, quizzes_json = ?
    WHERE id = ?
  `).run(
    next.kind, next.status, next.category, JSON.stringify(next.tags || []),
    next.recurrenceCount, next.ruleSummary, next.wrongSnippet, next.fixedSnippet,
    next.userSentence, next.correctedSentence, next.explanation,
    next.originalSnippet, next.originalAlignment, next.originalMode,
    JSON.stringify(next.quizzes || []), id
  );
  return getCandidate(id);
}

export function listEntries() {
  return db.prepare('SELECT * FROM entries ORDER BY created_at DESC').all().map(mapEntry);
}

export function getEntry(id) {
  return mapEntry(db.prepare('SELECT * FROM entries WHERE id = ?').get(id));
}

export function upsertEntry(e) {
  const now = new Date().toISOString();
  const existing = getEntry(e.id);
  if (existing) {
    const next = { ...existing, ...e, updatedAt: now };
    db.prepare(`
      UPDATE entries
      SET source = ?, kind = ?, category = ?, tags_json = ?, recurrence_count = ?, mastery = ?, rule_summary = ?, wrong_snippet = ?, fixed_snippet = ?, user_sentence = ?, corrected_sentence = ?, explanation = ?, original_snippet = ?, original_alignment = ?, original_mode = ?, quizzes_json = ?, last_quiz_id = ?, interval_days = ?, ease_factor = ?, reps = ?, lapses = ?, due_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      next.source, next.kind, next.category, JSON.stringify(next.tags || []),
      next.recurrenceCount, next.mastery, next.ruleSummary, next.wrongSnippet, next.fixedSnippet,
      next.userSentence, next.correctedSentence, next.explanation,
      next.originalSnippet, next.originalAlignment, next.originalMode,
      JSON.stringify(next.quizzes || []), next.lastQuizId || null,
      next.intervalDays, next.easeFactor, next.reps, next.lapses, next.dueAt, now, e.id
    );
    return getEntry(e.id);
  }

  db.prepare(`
    INSERT INTO entries (id, passage_id, source, kind, category, tags_json, recurrence_count, mastery, rule_summary, wrong_snippet, fixed_snippet, user_sentence, corrected_sentence, explanation, original_snippet, original_alignment, original_mode, quizzes_json, last_quiz_id, interval_days, ease_factor, reps, lapses, due_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    e.id, e.passageId || null, e.source || '', e.kind || 'error', e.category || 'lexis',
    JSON.stringify(e.tags || []), e.recurrenceCount || 1, e.mastery || 'weak',
    e.ruleSummary || '', e.wrongSnippet || '', e.fixedSnippet || '',
    e.userSentence || '', e.correctedSentence || '', e.explanation || '',
    e.originalSnippet || '', e.originalAlignment || 'aligned', e.originalMode || 'collapse',
    JSON.stringify(e.quizzes || []), e.lastQuizId || null,
    e.intervalDays ?? 1, e.easeFactor ?? 2.3, e.reps ?? 0, e.lapses ?? 0,
    e.dueAt || now, e.createdAt || now, now
  );
  return getEntry(e.id);
}

export function deleteEntry(id) {
  db.prepare('DELETE FROM review_logs WHERE entry_id = ?').run(id);
  db.prepare('DELETE FROM entries WHERE id = ?').run(id);
}

export function insertReviewLog({ id, entryId, quizId, rating, correct }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO review_logs (id, entry_id, quiz_id, rating, correct, reviewed_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, entryId, quizId || null, rating, correct ? 1 : 0, now);
}

/**
 * Count how many times similar tags have occurred in existing entries
 * so newly diagnosed errors automatically show accurate recurrence counts!
 */
export function estimateRecurrenceForTags(tags = []) {
  if (!tags || tags.length === 0) return 1;
  const entries = listEntries();
  let maxCount = 0;
  for (const e of entries) {
    const overlap = e.tags.some(t => tags.includes(t));
    if (overlap) maxCount = Math.max(maxCount, e.recurrenceCount || 1);
  }
  return maxCount + 1;
}

export function exportAllData() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    passages: listPassages(),
    candidates: listCandidates(),
    entries: listEntries(),
    chatMessages: db.prepare('SELECT * FROM chat_messages ORDER BY created_at ASC').all().map(mapChat),
    reviewLogs: db.prepare('SELECT * FROM review_logs ORDER BY reviewed_at ASC').all()
  };
}

export function importAllData(payload) {
  if (!payload || !Array.isArray(payload.entries)) {
    throw new Error('无效的备份 JSON 格式（缺少 entries 数组）');
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.exec('DELETE FROM review_logs; DELETE FROM chat_messages; DELETE FROM candidates; DELETE FROM entries; DELETE FROM passages;');
    for (const p of (payload.passages || [])) {
      db.prepare(`
        INSERT INTO passages (id, title, level, english_original, ai_chinese, user_draft, is_graded, ielts_json, highlights_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        p.id, p.title, p.level || 'CUSTOM', p.englishOriginal || '', p.aiChinese || '', p.userDraft || '',
        p.isGraded ? 1 : 0, p.ielts ? JSON.stringify(p.ielts) : null, JSON.stringify(p.highlights || []),
        p.createdAt || new Date().toISOString(), p.updatedAt || new Date().toISOString()
      );
    }
    for (const m of (payload.chatMessages || [])) {
      insertChatMessage(m);
    }
    for (const c of (payload.candidates || [])) {
      insertCandidate(c);
    }
    for (const e of (payload.entries || [])) {
      upsertEntry(e);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
