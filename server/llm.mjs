import crypto from 'node:crypto';

function uid(prefix = 'id') {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function hasLiveApiKey(settings) {
  if (!settings) return false;
  if (settings.provider === 'gemini') return Boolean(settings.geminiApiKey?.trim());
  // Allow Ollama / local OpenAI-compatible endpoints without API key if localhost
  const base = (settings.openaiBaseUrl || '').trim();
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(base);
  return Boolean(settings.openaiApiKey?.trim() || isLocal);
}

function extractJson(text) {
  if (!text) throw new Error('模型返回内容为空');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('模型未返回有效 JSON 结构');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function callLLM({ systemPrompt, userPrompt, settings, expectJson = false, temperature = 0.4 }) {
  if (settings.provider === 'gemini') {
    const model = settings.geminiModel || 'gemini-2.5-flash';
    const key = settings.geminiApiKey?.trim();
    if (!key) throw new Error('请先在设置页填写 Google Gemini API Key');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature,
        ...(expectJson ? { responseMimeType: 'application/json' } : {})
      }
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini API 错误 (${res.status})`);
    }
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    return expectJson ? extractJson(text) : text.trim();
  }

  // OpenAI-compatible protocol (OpenAI, DeepSeek, OpenRouter, Moonshot, Ollama, etc.)
  const baseUrl = (settings.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = settings.openaiModel || 'gpt-4o-mini';
  const apiKey = settings.openaiApiKey?.trim() || 'ollama';

  const body = {
    model,
    temperature,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.message || `OpenAI 兼容接口错误 (${res.status})`);
  }
  const text = data?.choices?.[0]?.message?.content || '';
  return expectJson ? extractJson(text) : text.trim();
}

// =========================================================
// 1. TEST CONNECTION
// =========================================================
export async function testConnection(settings) {
  if (!hasLiveApiKey(settings)) {
    return { ok: false, message: '尚未填写 API Key（当前运行在本地 Demo 模式）' };
  }
  const reply = await callLLM({
    systemPrompt: 'You are a connection verifier. Reply with exactly: OK',
    userPrompt: 'Ping',
    settings,
    expectJson: false,
    temperature: 0
  });
  return { ok: true, message: `连接成功（模型响应：${reply.slice(0, 24)}）` };
}

// =========================================================
// 2. STEP 2: ENGLISH ORIGINAL -> CHINESE PROMPT
// =========================================================
export async function translateToChinese(englishOriginal, settings) {
  if (!hasLiveApiKey(settings)) {
    return {
      demoMode: true,
      aiChinese: `【演示模式 · 请在右上角设置中填入 API Key 以启用真实 AI 中译】\n针对原文片段（共 ${englishOriginal.trim().split(/\s+/).length} 词）：请结合语义忠实、表达自然的中文语感进行回译练习。原文首句为：“${englishOriginal.trim().slice(0, 88)}...”`
    };
  }

  const aiChinese = await callLLM({
    systemPrompt:
      '你是一位精通英汉互译的高级文学与报刊译者。请将用户提供的英文经典片段翻译成自然、准确、信达雅的中文，供用户后续进行「回译（Back-Translation）」练习。只输出中文译文正文，不要加任何解释、前缀或引号。',
    userPrompt: englishOriginal,
    settings,
    expectJson: false,
    temperature: 0.3
  });

  return { demoMode: false, aiChinese };
}

// =========================================================
// 3. STEP 4-6: IELTS EVALUATION + 3-LAYER CANDIDATE EXTRACTION
// =========================================================
export async function evaluateIelts(passage, userDraft, settings) {
  if (!hasLiveApiKey(settings)) {
    return buildDemoEvaluation(passage, userDraft);
  }

  const systemPrompt = `你是一位资深雅思（IELTS）写作考官与英语回译教练。
请对照【经典英文原文】、【AI 参考中文】和【用户英文回译】，按照 IELTS 四维标准（TR 译意忠实度 / CC 连贯与衔接 / LR 词汇与搭配 / GRA 语法广度与准确）严格评分，并提炼 2 到 5 条最有价值的错题条目。

严格返回 JSON 对象，字段如下：
{
  "ielts": {
    "overall": 6.5,
    "tr": { "score": 7.0, "note": "简洁中文评语（<=40字）" },
    "cc": { "score": 6.5, "note": "简洁中文评语（<=40字）" },
    "lr": { "score": 6.0, "note": "简洁中文评语（<=40字）" },
    "gra": { "score": 6.5, "note": "简洁中文评语（<=40字）" }
  },
  "candidates": [
    {
      "category": "grammar | lexis | idiom | coherence | accuracy",
      "tags": ["二级标签1", "二级标签2"],
      "wrongSnippet": "必须逐字精确匹配用户译文中的出错词块（尽量短，2-6词）",
      "fixedSnippet": "最小改动修正示范（只改病灶，不重写整句）",
      "ruleSummary": "一句话核心背诵规律（<=35字，简明扼要）",
      "userSentence": "用户译文中包含该错处的完整句子",
      "correctedSentence": "最小修正后的完整句子",
      "explanation": "简短中文解释为什么错及如何记忆",
      "originalSnippet": "经典原文中对应的表达片段",
      "originalAlignment": "aligned（原文与修正思路相近）或 divergent（原文思路完全不同）",
      "quizzes": [
        {
          "type": "blind_spot | micro_translate | nuance_contrast | rule_recall",
          "typeName": "盲改排雷 | 微语境盲译 | 语域与搭配辨析 | 高频规则闪回",
          "contextNote": "如：全新语境 · 防推论",
          "prompt": "题目说明（必须使用与原文完全不同的新语境，不能太容易推论出答案！）",
          "chunks": ["仅 blind_spot 需要，4个短语切分数组"],
          "errorIndex": 1,
          "answerFix": "仅 blind_spot 需要：正确改法",
          "expectedKeywords": ["仅 micro_translate 需要：核心英文关键词数组"],
          "modelAnswer": "micro_translate / rule_recall 需要的标准参考答案",
          "options": ["仅 nuance_contrast 需要：3个语法都对但仅1个地道的选项"],
          "correctOption": 1
        }
      ]
    }
  ]
}

注意：
1. 每条 candidate 至少生成 2 道不同 type 的反推论题目，且严禁照搬用户原句，必须迁移到全新语境。
2. category 只能是 grammar / lexis / idiom / coherence / accuracy 之一。
3. wrongSnippet 必须与用户译文中的子串完全一致，以便前端精确下划线标注。`;

  const userPrompt = `【经典英文原文】\n${passage.englishOriginal}\n\n【参考中文】\n${passage.aiChinese}\n\n【用户英文回译】\n${userDraft}`;

  const parsed = await callLLM({
    systemPrompt,
    userPrompt,
    settings,
    expectJson: true,
    temperature: 0.35
  });

  const normalizedCandidates = (parsed.candidates || []).map(c => {
    const id = uid('cand');
    const alignment = c.originalAlignment === 'divergent' ? 'divergent' : 'aligned';
    return {
      id,
      passageId: passage.id,
      kind: 'error',
      status: 'pending',
      category: ['grammar', 'lexis', 'idiom', 'coherence', 'accuracy'].includes(c.category) ? c.category : 'lexis',
      tags: Array.isArray(c.tags) && c.tags.length > 0 ? c.tags.slice(0, 3) : ['待归类'],
      recurrenceCount: 1,
      ruleSummary: c.ruleSummary || '',
      wrongSnippet: c.wrongSnippet || '',
      fixedSnippet: c.fixedSnippet || '',
      userSentence: c.userSentence || '',
      correctedSentence: c.correctedSentence || '',
      explanation: c.explanation || '',
      originalSnippet: c.originalSnippet || '',
      originalAlignment: alignment,
      originalMode: alignment === 'divergent' ? 'collapse' : 'merge',
      quizzes: (c.quizzes || []).map(q => normalizeQuiz(q))
    };
  });

  const highlights = normalizedCandidates
    .filter(c => c.wrongSnippet && userDraft.includes(c.wrongSnippet))
    .map(c => ({
      candidateId: c.id,
      phrase: c.wrongSnippet,
      category: c.category
    }));

  return {
    demoMode: false,
    ielts: parsed.ielts,
    candidates: normalizedCandidates,
    highlights
  };
}

// =========================================================
// 4. POST-TRANSLATION AI DIALOGUE + DISCOVERY CAPTURE
// =========================================================
export async function askTutorDialogue(passage, chatHistory, userQuestion, settings) {
  if (!hasLiveApiKey(settings)) {
    return buildDemoDialogueReply(userQuestion);
  }

  const historyText = chatHistory
    .slice(-8)
    .map(m => `${m.role === 'user' ? '学习者' : 'AI 教练'}：${m.text}`)
    .join('\n');

  const systemPrompt = `你是一位严谨、简洁的英语回译与雅思写作私教。
学习者刚刚完成一段经典英文回译与雅思诊断，现在正在向你追问相关语法、近义词辨析、句型家族或原文地道表达。
请直接、有深度地回答他的问题，同时判断是否可以提炼出 1 条值得收编进「间隔复习卡片库」的关联知识点（discovery）。

严格返回 JSON：
{
  "reply": "清晰简洁的中文解答（可用项目符号分点，重点英文用原文写出）",
  "discovery": {
    "category": "grammar | lexis | idiom | coherence | accuracy",
    "tags": ["标签1", "标签2"],
    "wrongSnippet": "常见弱表达或误用对比",
    "fixedSnippet": "精准地道结构或辨析对照",
    "ruleSummary": "一句话核心记忆规律（<=38字）",
    "correctedSentence": "1 句地道示范例句",
    "explanation": "简明补充说明",
    "quizzes": [
      {
        "type": "nuance_contrast | micro_translate | blind_spot | rule_recall",
        "typeName": "题型中文名",
        "contextNote": "追问延伸 · 新语境检验",
        "prompt": "反推论测试题题干",
        "options": ["选项A", "选项B", "选项C"],
        "correctOption": 1,
        "expectedKeywords": ["关键词"],
        "modelAnswer": "标准答案"
      }
    ]
  }
}
如果该问题只是闲聊、无须收编卡片，可将 discovery 设为 null。`;

  const userPrompt = `【当前文章】${passage.title}\n【英文原文】${passage.englishOriginal}\n【用户译文】${passage.userDraft}\n\n【历史对话】\n${historyText || '（无）'}\n\n【本次追问】\n${userQuestion}`;

  const parsed = await callLLM({
    systemPrompt,
    userPrompt,
    settings,
    expectJson: true,
    temperature: 0.45
  });

  let discovery = null;
  if (parsed.discovery && parsed.discovery.ruleSummary) {
    const d = parsed.discovery;
    discovery = {
      id: uid('disc'),
      kind: 'discovery',
      category: ['grammar', 'lexis', 'idiom', 'coherence', 'accuracy'].includes(d.category) ? d.category : 'lexis',
      tags: Array.isArray(d.tags) && d.tags.length > 0 ? d.tags.slice(0, 3) : ['AI 追问延伸'],
      ruleSummary: d.ruleSummary,
      wrongSnippet: d.wrongSnippet || '泛化表达',
      fixedSnippet: d.fixedSnippet || d.ruleSummary,
      userSentence: `来源追问：${userQuestion}`,
      correctedSentence: d.correctedSentence || '',
      explanation: d.explanation || '',
      originalSnippet: 'AI 追问拓展知识点',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: (d.quizzes || []).map(q => normalizeQuiz(q))
    };
  }

  return {
    demoMode: false,
    reply: parsed.reply || '已收到你的追问。',
    discovery
  };
}

// =========================================================
// 5. STEP 7: GENERATE NEW ANTI-INFERENCE QUIZ VARIANT
// =========================================================
export async function generateQuizVariant(entry, settings) {
  if (!hasLiveApiKey(settings)) {
    const types = ['micro_translate', 'blind_spot', 'rule_recall'];
    const used = new Set((entry.quizzes || []).map(q => q.type));
    const pick = types.find(t => !used.has(t)) || 'rule_recall';
    if (pick === 'micro_translate') {
      return {
        demoMode: true,
        quiz: {
          id: uid('q'),
          enabled: true,
          type: 'micro_translate',
          typeName: '微语境盲译（变体）',
          contextNote: '演示变体 · 主动提取',
          prompt: `请在新语境中直接输出目标表达（避免写 “${entry.wrongSnippet}”）：\n提示规律：${entry.ruleSummary}`,
          expectedKeywords: (entry.fixedSnippet || '').split(/\s+/).filter(w => w.length > 3).slice(0, 2),
          modelAnswer: entry.fixedSnippet
        }
      };
    }
    return {
      demoMode: true,
      quiz: {
        id: uid('q'),
        enabled: true,
        type: 'rule_recall',
        typeName: '高频规则闪回（变体）',
        contextNote: '演示变体 · 纯主动提取',
        prompt: `快速回忆并口述：为什么 “${entry.wrongSnippet}” 不够地道？请说出对应的地道替换表达并造一个新句。`,
        modelAnswer: `${entry.fixedSnippet}（规律：${entry.ruleSummary}）`
      }
    };
  }

  const existingPrompts = (entry.quizzes || []).map(q => `- [${q.type}] ${q.prompt}`).join('\n');
  const systemPrompt = `你是反推论英语复习出题专家。请为给定错题/知识点生成 1 道全新的高阻力复习题，确保：
1. 必须迁移到全新语境，禁止复用原句或已有题干；
2. 禁止太容易从上下文猜出答案；
3. 优先选择尚未出现过的题型（blind_spot / micro_translate / nuance_contrast / rule_recall）。

严格返回 JSON：
{
  "type": "blind_spot | micro_translate | nuance_contrast | rule_recall",
  "typeName": "盲改排雷 | 微语境盲译 | 语域与搭配辨析 | 高频规则闪回",
  "contextNote": "简短说明（如：全新语境 · 无提示）",
  "prompt": "完整中文题干",
  "chunks": ["仅 blind_spot 需要：4段英文短语"],
  "errorIndex": 1,
  "answerFix": "仅 blind_spot 需要",
  "expectedKeywords": ["仅 micro_translate 需要"],
  "modelAnswer": "micro_translate 或 rule_recall 需要",
  "options": ["仅 nuance_contrast 需要：3个语法都对的句子"],
  "correctOption": 1
}`;

  const userPrompt = `【错误/弱表达】${entry.wrongSnippet}\n【正确示范】${entry.fixedSnippet}\n【核心规律】${entry.ruleSummary}\n【已有题目】\n${existingPrompts || '无'}`;

  const raw = await callLLM({
    systemPrompt,
    userPrompt,
    settings,
    expectJson: true,
    temperature: 0.7
  });

  return { demoMode: false, quiz: normalizeQuiz(raw) };
}

function normalizeQuiz(q = {}) {
  const validTypes = ['blind_spot', 'micro_translate', 'nuance_contrast', 'rule_recall'];
  let type = validTypes.includes(q.type) ? q.type : 'rule_recall';
  if (type === 'blind_spot' && (!Array.isArray(q.chunks) || q.chunks.length < 2)) type = 'rule_recall';
  if (type === 'nuance_contrast' && (!Array.isArray(q.options) || q.options.length < 2)) type = 'rule_recall';

  const typeNames = {
    blind_spot: '盲改排雷',
    micro_translate: '微语境盲译',
    nuance_contrast: '语域与搭配辨析',
    rule_recall: '高频规则闪回'
  };

  return {
    id: q.id || uid('q'),
    enabled: q.enabled !== false,
    type,
    typeName: q.typeName || typeNames[type],
    contextNote: q.contextNote || '新语境迁移 · 防推论',
    prompt: q.prompt || '请回忆该条目的核心表达与避坑规则。',
    chunks: type === 'blind_spot' ? q.chunks : undefined,
    errorIndex: type === 'blind_spot' ? Number(q.errorIndex ?? 0) : undefined,
    answerFix: type === 'blind_spot' ? (q.answerFix || '') : undefined,
    expectedKeywords: type === 'micro_translate' ? (Array.isArray(q.expectedKeywords) ? q.expectedKeywords : []) : undefined,
    forbiddenPattern: q.forbiddenPattern || undefined,
    modelAnswer: q.modelAnswer || '',
    options: type === 'nuance_contrast' ? q.options : undefined,
    correctOption: type === 'nuance_contrast' ? Number(q.correctOption ?? 0) : undefined
  };
}

// =========================================================
// DEMO MODE FALLBACKS (WORK OUT OF THE BOX BEFORE API KEY)
// =========================================================
function buildDemoEvaluation(passage, userDraft) {
  const isOrwell = passage.id === 'orwell-language' || /enough fresh|bring an effect|more clear/i.test(userDraft);
  if (isOrwell) {
    const c1 = {
      id: uid('cand'),
      passageId: passage.id,
      kind: 'error',
      status: 'pending',
      category: 'grammar',
      tags: ['副词语序', 'enough 用法'],
      recurrenceCount: 1,
      ruleSummary: 'enough 修饰形容词或副词时必须后置（adj. + enough），只有修饰名词时才可前置',
      wrongSnippet: 'enough fresh',
      fixedSnippet: 'fresh enough',
      userSentence: 'Is this image enough fresh to bring an effect?',
      correctedSentence: 'Is this image fresh enough to have an effect?',
      explanation: '受中文“足够鲜活”语序影响容易把 enough 放在形容词前，英语中须写 fresh enough。',
      originalSnippet: 'Is this image fresh enough to have an effect?',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        normalizeQuiz({
          type: 'blind_spot',
          prompt: '点击下面句子中存在【语序错误】的词块：',
          chunks: ['The proposed framework', 'is not enough robust', 'to withstand sudden', 'market volatility.'],
          errorIndex: 1,
          answerFix: 'is not robust enough'
        }),
        normalizeQuiz({
          type: 'micro_translate',
          prompt: '请翻译加粗部分（警惕语序）：\n“现有的监管措施还【不够透明】，难以赢得公众信任。”',
          expectedKeywords: ['transparent enough', 'clear enough'],
          modelAnswer: 'transparent enough'
        })
      ]
    };
    const c2 = {
      id: uid('cand'),
      passageId: passage.id,
      kind: 'error',
      status: 'pending',
      category: 'lexis',
      tags: ['动宾搭配', '万金油动词'],
      recurrenceCount: 1,
      ruleSummary: '“产生效果/影响”用 have / produce / exert an effect，不用 bring an effect',
      wrongSnippet: 'bring an effect',
      fixedSnippet: 'have / produce an effect',
      userSentence: 'Is this image enough fresh to bring an effect?',
      correctedSentence: 'Is this image fresh enough to have an effect?',
      explanation: 'bring 是高频中式万金油动词，与 effect 搭配生硬，应换用 have / produce / exert。',
      originalSnippet: 'fresh enough to have an effect',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        normalizeQuiz({
          type: 'nuance_contrast',
          prompt: '在正式书面语中表达“这项微调并未对转化率产生实质影响”，最地道的是：',
          options: [
            'The minor tweak failed to bring any real effect on conversion.',
            'The minor tweak failed to have any measurable effect on conversion.',
            'The minor tweak failed to do any measurable effect on conversion.'
          ],
          correctOption: 1
        })
      ]
    };
    const candidates = [c1, c2];
    const highlights = candidates
      .filter(c => userDraft.includes(c.wrongSnippet))
      .map(c => ({ candidateId: c.id, phrase: c.wrongSnippet, category: c.category }));

    return {
      demoMode: true,
      ielts: {
        overall: 7.0,
        tr: { score: 7.5, note: '原意忠实，四个递进问句节奏保留良好。' },
        cc: { score: 7.0, note: '句间衔接自然流畅。' },
        lr: { score: 6.5, note: 'bring an effect 属中式搭配；scrupulous 译作 careful 语域偏平。' },
        gra: { score: 6.5, note: 'enough fresh 出现典型副词语序失误。' }
      },
      candidates,
      highlights
    };
  }

  // Generic demo fallback for any custom passage before API key is configured
  const words = userDraft.trim().split(/\s+/);
  const sampleWrong = words.slice(0, Math.min(4, words.length)).join(' ') || 'your draft phrase';
  const cand = {
    id: uid('cand'),
    passageId: passage.id,
    kind: 'error',
    status: 'pending',
    category: 'idiom',
    tags: ['语域升级', '演示条目'],
    recurrenceCount: 1,
    ruleSummary: '演示模式：请在右上角齿轮设置中配置 OpenAI 兼容或 Gemini API Key 以获得真实逐句雅思批改',
    wrongSnippet: sampleWrong,
    fixedSnippet: '（接入真实 API 后自动生成最小改动示范）',
    userSentence: userDraft.slice(0, 140),
    correctedSentence: passage.englishOriginal.slice(0, 140),
    explanation: '当前尚未配置模型 API Key，系统返回了本地结构化演示数据，便于体验完整提炼与复习流程。',
    originalSnippet: passage.englishOriginal.slice(0, 90),
    originalAlignment: 'divergent',
    originalMode: 'collapse',
    quizzes: [
      normalizeQuiz({
        type: 'rule_recall',
        prompt: `回忆本段原文核心表达：“${passage.englishOriginal.slice(0, 60)}...” 的关键搭配是什么？`,
        modelAnswer: passage.englishOriginal.slice(0, 90)
      })
    ]
  };

  return {
    demoMode: true,
    ielts: {
      overall: 6.5,
      tr: { score: 7.0, note: '【演示评分】核心大意传达完整，配置 API Key 后可获逐句真实诊断。' },
      cc: { score: 6.5, note: '【演示评分】句间逻辑较通顺。' },
      lr: { score: 6.5, note: '【演示评分】建议参考经典原文中的精准动词与抽象名词搭配。' },
      gra: { score: 6.5, note: '【演示评分】整体句法清晰，可进一步丰富复杂句式。' }
    },
    candidates: [cand],
    highlights: sampleWrong ? [{ candidateId: cand.id, phrase: sampleWrong, category: 'idiom' }] : []
  };
}

function buildDemoDialogueReply(userQuestion) {
  if (/形式宾语|make it|find it|consider/i.test(userQuestion)) {
    return {
      demoMode: true,
      reply:
        '这是中文母语者最容易漏掉的一整个句型族。英语里表达“使/觉得/认为做某事如何”时，以下 6 个高频动词后若接“形容词 + to do”，都必须用形式宾语 it 占位：\n1. make / render it + adj. + (for sb.) to do\n2. find / consider / deem / regard it + adj. + to do\n例如：Many readers find it arduous to sustain focus.（不可写 find hard to sustain）。',
      discovery: {
        id: uid('disc'),
        kind: 'discovery',
        category: 'grammar',
        tags: ['形式宾语 it', '动词句型族'],
        ruleSummary: 'make / find / consider / deem / render + it + adj. + to do，绝不可省去 it',
        wrongSnippet: 'find hard to sustain / consider necessary to revise',
        fixedSnippet: 'find it hard to sustain / consider it necessary to revise',
        userSentence: `来源追问：${userQuestion}`,
        correctedSentence: 'Policymakers consider it imperative to curb emissions.',
        explanation: '凡是“动词 + 宾语补足语 + 真正宾语（to do / that 从句）”结构，均需 it 作形式宾语。',
        originalSnippet: 'AI 追问拓展：make / render / find / consider / deem',
        originalAlignment: 'aligned',
        originalMode: 'merge',
        quizzes: [
          normalizeQuiz({
            type: 'micro_translate',
            prompt: '请将加粗部分译为地道正式英语（使用 consider / find 句型）：\n“审计委员会【认为公开资金流向至关重要】。”',
            expectedKeywords: ['consider it', 'find it', 'deem it'],
            modelAnswer: 'consider it vital / essential to disclose funding flows'
          }),
          normalizeQuiz({
            type: 'blind_spot',
            prompt: '点击下面句子中存在【结构缺失】的词块：',
            chunks: ['Remote teams often', 'find increasingly difficult', 'to preserve spontaneous', 'creative collaboration.'],
            errorIndex: 1,
            answerFix: 'find it increasingly difficult（不可省去形式宾语 it）'
          })
        ]
      }
    };
  }

  if (/yield|generate|bring|insight/i.test(userQuestion)) {
    return {
      demoMode: true,
      reply:
        'bring 是高频口语万金油，在雅思写作 7.5+ 中显得信息密度偏低：\n• yield：强调“经由投入、努力或长期过程换来的回报/洞察”（yield insight / results / returns）。\n• generate：偏“持续催生、引发大量效应”（generate debate / revenue / momentum）。\n• foster / cultivate：偏“培育无形品质”（foster trust / critical thinking）。',
      discovery: {
        id: uid('disc'),
        kind: 'discovery',
        category: 'lexis',
        tags: ['动词精准度', '动宾搭配'],
        ruleSummary: '告别万金油 bring：投入换取回报用 yield，催生讨论/收益用 generate，培育信任用 foster',
        wrongSnippet: 'bring insight / bring debate / bring trust',
        fixedSnippet: 'yield insight / generate debate / foster trust',
        userSentence: `来源追问：${userQuestion}`,
        correctedSentence: 'Rigorous inquiry yields insight, generates debate, and fosters public trust.',
        explanation: '精准动词能直接拉开雅思 LR 6.0 与 7.5+ 的差距。',
        originalSnippet: 'sharpens judgment and yields lasting insight',
        originalAlignment: 'aligned',
        originalMode: 'merge',
        quizzes: [
          normalizeQuiz({
            type: 'nuance_contrast',
            prompt: '表达“透明的沟通能在团队中逐步培育信任”，最精准的动词搭配是：',
            options: [
              'Transparent communication gradually brings trust within a team.',
              'Transparent communication gradually yields trust within a team.',
              'Transparent communication gradually fosters trust within a team.'
            ],
            correctOption: 2
          })
        ]
      }
    };
  }

  return {
    demoMode: true,
    reply: `【演示模式回复】针对你的追问「${userQuestion}」：\n在雅思 7.5+ 与经典报刊语域中，建议优先区分“动作主体的自然度”与“动词的语义精度”。在右上角设置中配置 OpenAI 兼容或 Gemini API Key 后，这里将提供实时深度解析并自动析出可背诵的关联知识点卡片。`,
    discovery: {
      id: uid('disc'),
      kind: 'discovery',
      category: 'idiom',
      tags: ['AI 追问笔记', '书面语域'],
      ruleSummary: `追问提炼：针对“${userQuestion.slice(0, 26)}”的核心辨析与书面替换规则`,
      wrongSnippet: '泛化直译表达（可在提炼台微调）',
      fixedSnippet: '地道书面替换骨架（可在提炼台微调）',
      userSentence: `来源追问：${userQuestion}`,
      correctedSentence: '可在「02 条目提炼台」中补充完整例句。',
      explanation: '由译后 AI 追问捕获的关联知识盲区。',
      originalSnippet: 'AI 追问拓展知识点',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        normalizeQuiz({
          type: 'rule_recall',
          prompt: `回忆你此前向 AI 追问的知识点：「${userQuestion}」，请口述其核心规律与适用场景。`,
          modelAnswer: '对照你在提炼台整理的 Layer 1 记忆锚点核对。'
        })
      ]
    }
  };
}
