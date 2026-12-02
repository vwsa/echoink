import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as db from './db.mjs';
import * as llm from './llm.mjs';
import { computeNextSchedule, previewSchedules, pickNextQuiz } from './srs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3001);

function uid(prefix = 'id') {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('无效的 JSON 请求体'));
      }
    });
    req.on('error', reject);
  });
}

function maskSettings(s) {
  return {
    provider: s.provider,
    openaiBaseUrl: s.openaiBaseUrl,
    openaiModel: s.openaiModel,
    openaiHasKey: Boolean(s.openaiApiKey?.trim()),
    openaiKeyMasked: s.openaiApiKey ? `${s.openaiApiKey.slice(0, 4)}••••${s.openaiApiKey.slice(-4)}` : '',
    geminiModel: s.geminiModel,
    geminiHasKey: Boolean(s.geminiApiKey?.trim()),
    geminiKeyMasked: s.geminiApiKey ? `${s.geminiApiKey.slice(0, 4)}••••${s.geminiApiKey.slice(-4)}` : '',
    liveMode: llm.hasLiveApiKey(s)
  };
}

function enrichEntry(entry) {
  const now = Date.now();
  const dueMs = new Date(entry.dueAt).getTime();
  const dueInDays = Math.ceil((dueMs - now) / (24 * 60 * 60 * 1000));
  return {
    ...entry,
    isDue: dueMs <= now,
    dueInDays: dueMs <= now ? 0 : Math.max(1, dueInDays),
    nextQuiz: pickNextQuiz(entry),
    schedulePreview: previewSchedules(entry)
  };
}

function computeAnalytics(entries) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const DAY_MS = 24 * 60 * 60 * 1000;

  const catCounts = { grammar: 0, lexis: 0, idiom: 0, coherence: 0, accuracy: 0 };
  const tagCounts = {};
  const forecast7d = Array.from({ length: 7 }, (_, i) => ({
    day: i === 0 ? 'D0' : `D+${i}`,
    count: 0,
    active: i === 0
  }));

  let dueToday = 0;
  let mastered = 0;
  let errorCount = 0;
  let discoveryCount = 0;

  for (const e of entries) {
    if (e.kind === 'discovery') discoveryCount++;
    else errorCount++;
    if (e.mastery === 'mastered') mastered++;

    catCounts[e.category] = (catCounts[e.category] || 0) + (e.recurrenceCount || 1);
    for (const t of (e.tags || [])) {
      tagCounts[t] = (tagCounts[t] || 0) + (e.recurrenceCount || 1);
    }

    const dueMs = new Date(e.dueAt).getTime();
    if (dueMs <= now.getTime()) {
      dueToday++;
      forecast7d[0].count++;
    } else {
      const diffDays = Math.floor((dueMs - startOfToday) / DAY_MS);
      if (diffDays >= 0 && diffDays < 7) {
        forecast7d[diffDays].count++;
      }
    }
  }

  const tagList = Object.entries(tagCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const catList = Object.entries(catCounts)
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count);

  return {
    dueToday,
    totalEntries: entries.length,
    errorCount,
    discoveryCount,
    mastered,
    topTag: tagList[0] || { name: 'NONE', count: 0 },
    tagList,
    catList,
    forecast7d
  };
}

function serveStatic(req, res) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404);
    res.end('Frontend not built yet. Run npm run dev or npm run build.');
    return;
  }
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.png': 'image/png'
  }[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  if (!pathname.startsWith('/api/')) {
    return serveStatic(req, res);
  }

  try {
    // --- BOOTSTRAP ---
    if (req.method === 'GET' && pathname === '/api/bootstrap') {
      const passages = db.listPassages();
      const candidates = db.listCandidates();
      const entries = db.listEntries().map(enrichEntry);
      const activePassageId = passages[0]?.id || null;
      const chatMessages = activePassageId ? db.listChatMessages(activePassageId) : [];
      const settings = maskSettings(db.getSettings());
      return sendJson(res, 200, {
        passages,
        candidates,
        entries,
        chatMessages,
        analytics: computeAnalytics(entries),
        settings
      });
    }

    // --- SETTINGS ---
    if (req.method === 'GET' && pathname === '/api/settings') {
      return sendJson(res, 200, maskSettings(db.getSettings()));
    }

    if (req.method === 'PUT' && pathname === '/api/settings') {
      const body = await readBody(req);
      const patch = {};
      if (body.provider) patch.provider = body.provider;
      if (body.openaiBaseUrl !== undefined) patch.openaiBaseUrl = body.openaiBaseUrl;
      if (body.openaiModel !== undefined) patch.openaiModel = body.openaiModel;
      if (body.openaiApiKey !== undefined && body.openaiApiKey !== '') patch.openaiApiKey = body.openaiApiKey;
      if (body.clearOpenaiKey) patch.openaiApiKey = '';
      if (body.geminiModel !== undefined) patch.geminiModel = body.geminiModel;
      if (body.geminiApiKey !== undefined && body.geminiApiKey !== '') patch.geminiApiKey = body.geminiApiKey;
      if (body.clearGeminiKey) patch.geminiApiKey = '';
      const saved = db.saveSettings(patch);
      return sendJson(res, 200, maskSettings(saved));
    }

    if (req.method === 'POST' && pathname === '/api/settings/test') {
      const body = await readBody(req);
      const current = db.getSettings();
      const merged = {
        ...current,
        ...(body.provider ? { provider: body.provider } : {}),
        ...(body.openaiBaseUrl ? { openaiBaseUrl: body.openaiBaseUrl } : {}),
        ...(body.openaiModel ? { openaiModel: body.openaiModel } : {}),
        ...(body.openaiApiKey ? { openaiApiKey: body.openaiApiKey } : {}),
        ...(body.geminiModel ? { geminiModel: body.geminiModel } : {}),
        ...(body.geminiApiKey ? { geminiApiKey: body.geminiApiKey } : {})
      };
      const result = await llm.testConnection(merged);
      return sendJson(res, 200, result);
    }

    // --- PASSAGES ---
    if (req.method === 'GET' && pathname === '/api/passages') {
      return sendJson(res, 200, db.listPassages());
    }

    if (req.method === 'POST' && pathname === '/api/passages') {
      const body = await readBody(req);
      const englishOriginal = (body.englishOriginal || '').trim();
      if (!englishOriginal) return sendJson(res, 400, { error: '请输入英文原文片段' });
      const title = (body.title || '').trim() || `自定义选段 · ${new Date().toLocaleDateString('zh-CN')}`;
      const id = uid('pass');
      let aiChinese = (body.aiChinese || '').trim();
      let demoMode = false;
      if (!aiChinese && body.autoTranslate !== false) {
        const translated = await llm.translateToChinese(englishOriginal, db.getSettings());
        aiChinese = translated.aiChinese;
        demoMode = translated.demoMode;
      }
      const passage = db.createPassage({ id, title, level: body.level || 'CUSTOM', englishOriginal, aiChinese });
      return sendJson(res, 201, { passage, demoMode });
    }

    const passageMatch = pathname.match(/^\/api\/passages\/([^/]+)$/);
    if (passageMatch) {
      const id = passageMatch[1];
      if (req.method === 'PATCH') {
        const body = await readBody(req);
        const updated = db.updatePassage(id, body);
        if (!updated) return sendJson(res, 404, { error: '选段不存在' });
        return sendJson(res, 200, updated);
      }
      if (req.method === 'DELETE') {
        db.deletePassage(id);
        return sendJson(res, 200, { ok: true });
      }
    }

    const translateMatch = pathname.match(/^\/api\/passages\/([^/]+)\/translate$/);
    if (req.method === 'POST' && translateMatch) {
      const passage = db.getPassage(translateMatch[1]);
      if (!passage) return sendJson(res, 404, { error: '选段不存在' });
      const { aiChinese, demoMode } = await llm.translateToChinese(passage.englishOriginal, db.getSettings());
      const updated = db.updatePassage(passage.id, { aiChinese });
      return sendJson(res, 200, { passage: updated, demoMode });
    }

    const gradeMatch = pathname.match(/^\/api\/passages\/([^/]+)\/grade$/);
    if (req.method === 'POST' && gradeMatch) {
      const passage = db.getPassage(gradeMatch[1]);
      if (!passage) return sendJson(res, 404, { error: '选段不存在' });
      const body = await readBody(req);
      const userDraft = (body.userDraft ?? passage.userDraft ?? '').trim();
      if (!userDraft) return sendJson(res, 400, { error: '请先输入你的英文回译' });

      const result = await llm.evaluateIelts(passage, userDraft, db.getSettings());
      const updatedPassage = db.updatePassage(passage.id, {
        userDraft,
        isGraded: true,
        ielts: result.ielts,
        highlights: result.highlights
      });

      const savedCandidates = [];
      for (const c of result.candidates) {
        c.recurrenceCount = db.estimateRecurrenceForTags(c.tags);
        savedCandidates.push(db.insertCandidate(c));
      }

      return sendJson(res, 200, {
        passage: updatedPassage,
        candidates: db.listCandidates(),
        newCandidates: savedCandidates,
        demoMode: result.demoMode
      });
    }

    const chatMatch = pathname.match(/^\/api\/passages\/([^/]+)\/chat$/);
    if (chatMatch) {
      const passageId = chatMatch[1];
      if (req.method === 'GET') {
        return sendJson(res, 200, db.listChatMessages(passageId));
      }
      if (req.method === 'POST') {
        const passage = db.getPassage(passageId);
        if (!passage) return sendJson(res, 404, { error: '选段不存在' });
        const body = await readBody(req);
        const question = (body.question || '').trim();
        if (!question) return sendJson(res, 400, { error: '追问内容不能为空' });

        const history = db.listChatMessages(passageId);
        const userMsg = db.insertChatMessage({
          id: uid('msg'),
          passageId,
          role: 'user',
          text: question,
          discovery: null,
          captured: false
        });

        const aiResult = await llm.askTutorDialogue(passage, history, question, db.getSettings());
        const aiMsg = db.insertChatMessage({
          id: uid('msg'),
          passageId,
          role: 'ai',
          text: aiResult.reply,
          discovery: aiResult.discovery,
          captured: false
        });

        return sendJson(res, 200, {
          userMessage: userMsg,
          aiMessage: aiMsg,
          messages: db.listChatMessages(passageId),
          demoMode: aiResult.demoMode
        });
      }
    }

    const captureMatch = pathname.match(/^\/api\/chat\/([^/]+)\/capture$/);
    if (req.method === 'POST' && captureMatch) {
      const msgId = captureMatch[1];
      const body = await readBody(req);
      const discovery = body.discovery;
      if (!discovery) return sendJson(res, 400, { error: '缺少可收编的知识点数据' });

      const cand = db.insertCandidate({
        ...discovery,
        id: discovery.id || uid('disc'),
        passageId: body.passageId || null,
        kind: 'discovery',
        status: 'pending',
        recurrenceCount: 1
      });
      db.markMessageCaptured(msgId);
      return sendJson(res, 201, { candidate: cand, candidates: db.listCandidates() });
    }

    // --- CANDIDATES (DISTILL WORKBENCH) ---
    const candMatch = pathname.match(/^\/api\/candidates\/([^/]+)$/);
    if (candMatch && req.method === 'PATCH') {
      const body = await readBody(req);
      const updated = db.updateCandidate(candMatch[1], body);
      if (!updated) return sendJson(res, 404, { error: '候选条目不存在' });
      return sendJson(res, 200, updated);
    }

    const candQuizMatch = pathname.match(/^\/api\/candidates\/([^/]+)\/generate-quiz$/);
    if (req.method === 'POST' && candQuizMatch) {
      const cand = db.getCandidate(candQuizMatch[1]);
      if (!cand) return sendJson(res, 404, { error: '候选条目不存在' });
      const { quiz, demoMode } = await llm.generateQuizVariant(cand, db.getSettings());
      const updated = db.updateCandidate(cand.id, { quizzes: [...(cand.quizzes || []), quiz] });
      return sendJson(res, 200, { candidate: updated, quiz, demoMode });
    }

    const candCommitMatch = pathname.match(/^\/api\/candidates\/([^/]+)\/commit$/);
    if (req.method === 'POST' && candCommitMatch) {
      const cand = db.getCandidate(candCommitMatch[1]);
      if (!cand) return sendJson(res, 404, { error: '候选条目不存在' });
      const passage = cand.passageId ? db.getPassage(cand.passageId) : null;
      const source = cand.kind === 'discovery' ? 'AI 追问延伸' : (passage?.title || '回译练习');

      db.updateCandidate(cand.id, { status: 'saved' });
      const mainEntry = db.upsertEntry({
        id: `entry-${cand.id}`,
        passageId: cand.passageId,
        source,
        kind: cand.kind,
        category: cand.category,
        tags: cand.tags,
        recurrenceCount: cand.recurrenceCount,
        mastery: 'weak',
        ruleSummary: cand.ruleSummary,
        wrongSnippet: cand.wrongSnippet,
        fixedSnippet: cand.fixedSnippet,
        userSentence: cand.userSentence,
        correctedSentence: cand.correctedSentence,
        explanation: cand.explanation,
        originalSnippet: cand.originalSnippet,
        originalAlignment: cand.originalAlignment,
        originalMode: cand.originalMode,
        quizzes: cand.quizzes,
        intervalDays: 1,
        easeFactor: 2.3,
        reps: 0,
        lapses: 0,
        dueAt: new Date().toISOString()
      });

      // Layer 3 Smart Routing: if user chose "split" on a divergent original, create a standalone idiomatic expression card!
      let splitEntry = null;
      if (cand.kind === 'error' && cand.originalAlignment === 'divergent' && cand.originalMode === 'split' && cand.originalSnippet) {
        splitEntry = db.upsertEntry({
          id: `expr-${cand.id}`,
          passageId: cand.passageId,
          source: `${source} · 原文拆分`,
          kind: 'discovery',
          category: 'idiom',
          tags: ['地道表达卡', ...cand.tags.slice(0, 1)],
          recurrenceCount: 1,
          mastery: 'weak',
          ruleSummary: `经典原文另辟蹊径的地道写法（拆分自纠错卡，独立记忆）`,
          wrongSnippet: cand.fixedSnippet,
          fixedSnippet: cand.originalSnippet,
          userSentence: cand.userSentence,
          correctedSentence: cand.originalSnippet,
          explanation: `原文与个人译法思路不同，已自动拆分为独立表达卡，避免纠错卡信息过载。`,
          originalSnippet: cand.originalSnippet,
          originalAlignment: 'aligned',
          originalMode: 'merge',
          quizzes: [
            {
              id: uid('q'),
              enabled: true,
              type: 'rule_recall',
              typeName: '地道表达闪回',
              contextNote: '拆分表达卡 · 进阶升级',
              prompt: `回忆经典原文如何更地道地表达“${cand.fixedSnippet}”？`,
              modelAnswer: cand.originalSnippet
            }
          ],
          intervalDays: 1,
          easeFactor: 2.3,
          reps: 0,
          lapses: 0,
          dueAt: new Date().toISOString()
        });
      }

      const entries = db.listEntries().map(enrichEntry);
      return sendJson(res, 200, {
        entry: enrichEntry(mainEntry),
        splitEntry: splitEntry ? enrichEntry(splitEntry) : null,
        candidates: db.listCandidates(),
        entries,
        analytics: computeAnalytics(entries)
      });
    }

    // --- ENTRIES & REVIEW ---
    if (req.method === 'GET' && pathname === '/api/entries') {
      const entries = db.listEntries().map(enrichEntry);
      return sendJson(res, 200, { entries, analytics: computeAnalytics(entries) });
    }

    const entryMatch = pathname.match(/^\/api\/entries\/([^/]+)$/);
    if (entryMatch) {
      const id = entryMatch[1];
      if (req.method === 'DELETE') {
        db.deleteEntry(id);
        const entries = db.listEntries().map(enrichEntry);
        return sendJson(res, 200, { entries, analytics: computeAnalytics(entries) });
      }
    }

    const reviewMatch = pathname.match(/^\/api\/entries\/([^/]+)\/review$/);
    if (req.method === 'POST' && reviewMatch) {
      const entry = db.getEntry(reviewMatch[1]);
      if (!entry) return sendJson(res, 404, { error: '条目不存在' });
      const body = await readBody(req);
      const rating = ['again', 'hard', 'good', 'easy'].includes(body.rating) ? body.rating : 'good';
      const nextSched = computeNextSchedule(entry, rating);

      const updated = db.upsertEntry({
        ...entry,
        ...nextSched,
        lastQuizId: body.quizId || entry.lastQuizId
      });
      db.insertReviewLog({
        id: uid('log'),
        entryId: entry.id,
        quizId: body.quizId || null,
        rating,
        correct: rating !== 'again'
      });

      const entries = db.listEntries().map(enrichEntry);
      return sendJson(res, 200, {
        entry: enrichEntry(updated),
        entries,
        analytics: computeAnalytics(entries)
      });
    }

    // --- BACKUP EXPORT / IMPORT ---
    if (req.method === 'GET' && pathname === '/api/export') {
      return sendJson(res, 200, db.exportAllData());
    }

    if (req.method === 'POST' && pathname === '/api/import') {
      const body = await readBody(req);
      db.importAllData(body);
      const entries = db.listEntries().map(enrichEntry);
      return sendJson(res, 200, {
        ok: true,
        passages: db.listPassages(),
        candidates: db.listCandidates(),
        entries,
        analytics: computeAnalytics(entries)
      });
    }

    return sendJson(res, 404, { error: `未知接口：${pathname}` });
  } catch (err) {
    console.error('[API Error]', err);
    return sendJson(res, 500, { error: err?.message || '服务器内部错误' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[EchoInk API] listening on http://127.0.0.1:${PORT}`);
});
