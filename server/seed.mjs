const DAY_MS = 24 * 60 * 60 * 1000;

export function getSeedData() {
  const now = Date.now();
  const iso = (offsetDays = 0) => new Date(now + offsetDays * DAY_MS).toISOString();

  const passages = [
    {
      id: 'economist-attention',
      title: 'The Economist / 碎片化时代的深度阅读',
      level: 'IELTS 8.0+',
      englishOriginal:
        'Constant notifications do more than merely interrupt our work; they quietly erode our capacity for sustained contemplation. When the mind grows accustomed to skimming rapid streams of fragments, sitting with a demanding text begins to feel strangely arduous. Yet it is precisely this unhurried wrestling with complex ideas that sharpens judgment and yields lasting insight.',
      aiChinese:
        '持续不断的通知远不止打断我们的工作那么简单，它们还在悄无声息地侵蚀我们进行持续深度思考的能力。当大脑习惯于快速浏览碎片化的信息流时，静下心来读一篇有难度的文章便会显得格外吃力。然而，恰恰是这种不疾不徐地与复杂思想反复角力的过程，才锤炼了判断力，并带来持久的洞察。',
      userDraft:
        'Continuous notifications do more than just disturb our work; they quietly damage our ability of deep thinking. When our minds get used to scan fast fragment information, reading a difficult article makes people hard to focus. However, it is exactly this slow struggle with complex ideas that sharpens judgment and brings serious insight.',
      isGraded: 1,
      ielts: {
        overall: 6.5,
        tr: { score: 7.0, note: '主干语义完整，但“持久的洞察”误译为 serious insight。' },
        cc: { score: 6.5, note: '句间衔接清晰，但第二句主语切换生硬（makes people...）。' },
        lr: { score: 6.0, note: '存在中式动宾搭配（bring insight）与介词错误（ability of）。' },
        gra: { score: 6.5, note: 'get used to 后误接动词原形；缺少形式宾语 it。' }
      },
      highlights: [
        { candidateId: 'cand-1', phrase: 'ability of deep thinking', category: 'lexis' },
        { candidateId: 'cand-2', phrase: 'get used to scan', category: 'grammar' },
        { candidateId: 'cand-3', phrase: 'makes people hard to focus', category: 'idiom' },
        { candidateId: 'cand-4', phrase: 'brings serious insight', category: 'accuracy' }
      ],
      createdAt: iso(-1),
      updatedAt: iso(0)
    },
    {
      id: 'orwell-language',
      title: 'George Orwell / Politics and the English Language',
      level: 'CLASSIC ESSAY',
      englishOriginal:
        'A scrupulous writer, in every sentence that he writes, will ask himself at least four questions, thus: What am I trying to say? What words will express it? What image or idiom will make it clearer? Is this image fresh enough to have an effect?',
      aiChinese:
        '一位严谨的写作者，在落笔写下每一个句子时，至少会扪心自问四个问题：我究竟想表达什么？用哪些词才能传达出来？怎样的意象或习语能让意思更明晰？这个意象是否足够鲜活，从而产生打动人心的效果？',
      userDraft:
        'A careful writer will ask himself at least four questions in every sentence he writes: What am I trying to say? What words can express it? What image or idiom will make it more clear? Is this image enough fresh to bring an effect?',
      isGraded: 0,
      ielts: null,
      highlights: [],
      createdAt: iso(-2),
      updatedAt: iso(-2)
    }
  ];

  const chatMessages = [
    {
      id: 'msg-seed-1',
      passageId: 'economist-attention',
      role: 'user',
      text: '原文用 erode our capacity 而不是我写的 damage our ability，erode 和 undermine、damage 的核心区别是什么？平时还能搭配哪些抽象名词？',
      discovery: null,
      captured: 0,
      createdAt: iso(0)
    },
    {
      id: 'msg-seed-2',
      passageId: 'economist-attention',
      role: 'ai',
      text: '很敏锐的追问。三者的核心差异在于「速度与隐蔽性」：\n• damage：通用词，多指一次性的、显性的物理或功能损害。\n• erode：原意“水土侵蚀”，极适合修饰“悄无声息、日积月累的消磨”（对应前文 quietly），常搭配 trust / confidence / capacity / authority。\n• undermine：原意“挖墙脚”，强调从根基处削弱合法性或稳定性（undermine credibility / stability）。',
      discovery: {
        id: 'disc-erode',
        kind: 'discovery',
        category: 'lexis',
        tags: ['近义动词辨析', '隐喻搭配'],
        ruleSummary: 'erode 强调“日积月累的悄然侵蚀”（trust / capacity），undermine 强调“动摇根基”（credibility），比 damage 更具画面感',
        wrongSnippet: 'quietly damage trust / slowly damage ability',
        fixedSnippet: 'quietly erode trust / gradually erode capacity',
        userSentence: '延伸自追问：对比原文 erode our capacity 与个人译文 damage our ability。',
        correctedSentence: 'Repeated policy reversals quietly erode public trust.',
        explanation: '只要语境包含“缓慢、长期、不知不觉”，优先用 erode 替代泛化的 damage。',
        originalSnippet: 'they quietly erode our capacity for sustained contemplation',
        originalAlignment: 'aligned',
        originalMode: 'merge',
        quizzes: [
          {
            id: 'q-d-erode-1',
            enabled: true,
            type: 'nuance_contrast',
            typeName: '近义动词语境辨析',
            contextNote: '追问收编 · 考缓慢侵蚀语境',
            prompt: '表达“长期高通胀正在悄无声息地蚕食中产阶层的购买力”，最贴切的动词是：',
            options: [
              'Persistent inflation is quietly damaging middle-class purchasing power.',
              'Persistent inflation is quietly eroding middle-class purchasing power.',
              'Persistent inflation is quietly breaking middle-class purchasing power.'
            ],
            correctOption: 1
          }
        ]
      },
      captured: 0,
      createdAt: iso(0)
    }
  ];

  const candidates = [
    {
      id: 'cand-1',
      passageId: 'economist-attention',
      kind: 'error',
      status: 'pending',
      category: 'lexis',
      tags: ['介词固定搭配', '抽象名词'],
      recurrenceCount: 4,
      ruleSummary: 'ability 后接“做某事的能力”用 to do，接名词领域用 capacity for，极少用 ability of doing',
      wrongSnippet: 'ability of deep thinking',
      fixedSnippet: 'ability to think deeply / capacity for deep thought',
      userSentence: 'they quietly damage our ability of deep thinking.',
      correctedSentence: 'they quietly undermine our ability to think deeply.',
      explanation: '中文“……的能力”易直译为 ability of，英语中须用 ability to do 或 capacity for + 名词。',
      originalSnippet: 'quietly erode our capacity for sustained contemplation',
      originalAlignment: 'divergent',
      originalMode: 'collapse',
      quizzes: [
        {
          id: 'q-c1-1',
          enabled: true,
          type: 'blind_spot',
          typeName: '盲改排雷',
          contextNote: '全新语境 · 不标红错处',
          prompt: '点击下面句子中存在【隐蔽搭配错误】的词块：',
          chunks: ['Chronic sleep deprivation', 'gradually weakens', 'our ability of making', 'rational financial decisions.'],
          errorIndex: 2,
          answerFix: 'our ability to make / our capacity for making'
        },
        {
          id: 'q-c1-2',
          enabled: true,
          type: 'micro_translate',
          typeName: '微语境盲译',
          contextNote: '无英文骨架 · 倒逼主动提取',
          prompt: '请将加粗部分译为地道书面英语：\n“长期依赖算法推荐会削弱我们【独立判断的能力】。”',
          expectedKeywords: ['ability to', 'capacity for'],
          modelAnswer: 'weaken our ability to judge independently / erode our capacity for independent judgment'
        }
      ],
      createdAt: iso(0)
    },
    {
      id: 'cand-2',
      passageId: 'economist-attention',
      kind: 'error',
      status: 'pending',
      category: 'grammar',
      tags: ['非谓语动词', 'to 作介词'],
      recurrenceCount: 3,
      ruleSummary: 'get / be used to 中 to 为介词，后须接 V-ing 或名词（区别于 used to do 过去常常）',
      wrongSnippet: 'get used to scan',
      fixedSnippet: 'get used to scanning',
      userSentence: 'When our minds get used to scan fast fragment information,',
      correctedSentence: 'When our minds get used to scanning rapid streams of fragmented information,',
      explanation: '受 used to do 干扰容易漏掉动名词；书面语可进一步升级为 grow accustomed to + V-ing。',
      originalSnippet: 'grows accustomed to skimming rapid streams of fragments',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        {
          id: 'q-c2-1',
          enabled: true,
          type: 'nuance_contrast',
          typeName: '细微结构辨析',
          contextNote: '辨析 to 的词性',
          prompt: '表达“现代读者已习惯快速掠过长段落”，语法与语域均准确的一项是：',
          options: [
            'Modern readers have grown used to skim lengthy paragraphs.',
            'Modern readers used to skimming lengthy paragraphs nowadays.',
            'Modern readers have grown accustomed to skimming lengthy paragraphs.'
          ],
          correctOption: 2
        }
      ],
      createdAt: iso(0)
    },
    {
      id: 'cand-3',
      passageId: 'economist-attention',
      kind: 'error',
      status: 'pending',
      category: 'idiom',
      tags: ['中式直译', '形式宾语 it'],
      recurrenceCount: 5,
      ruleSummary: '“让某人很难做某事”禁用 make sb. hard to do，须用形式宾语 make it hard for sb. to do',
      wrongSnippet: 'makes people hard to focus',
      fixedSnippet: 'makes it hard for people to focus',
      userSentence: 'reading a difficult article makes people hard to focus.',
      correctedSentence: 'reading a demanding article makes it hard for people to focus.',
      explanation: '形容词 hard 修饰的是 focus 这个动作而非 people，必须引入形式宾语 it。',
      originalSnippet: 'sitting with a demanding text begins to feel strangely arduous',
      originalAlignment: 'divergent',
      originalMode: 'collapse',
      quizzes: [
        {
          id: 'q-c3-1',
          enabled: true,
          type: 'micro_translate',
          typeName: '微语境盲译',
          contextNote: '新语境迁移 · 专治高频顽疾',
          prompt: '请翻译加粗部分（杜绝中式直译）：\n“背景噪音【让候选人很难保持冷静】。”',
          expectedKeywords: ['make it', 'hard for', 'difficult for'],
          modelAnswer: 'makes it hard/difficult for candidates to stay calm'
        },
        {
          id: 'q-c3-2',
          enabled: true,
          type: 'rule_recall',
          typeName: '高频规则闪回',
          contextNote: '纯主动提取 · 无提示',
          prompt: '回忆并口述：为什么 “X makes people difficult to Y” 是错误结构？标准纠偏模板是什么？',
          modelAnswer: 'difficult 修饰动作而非人；必须使用形式宾语：make it + adj. + for sb. to do sth.'
        }
      ],
      createdAt: iso(0)
    },
    {
      id: 'cand-4',
      passageId: 'economist-attention',
      kind: 'error',
      status: 'pending',
      category: 'accuracy',
      tags: ['动宾搭配', '语义偏移'],
      recurrenceCount: 2,
      ruleSummary: '“带来持久洞察”用 yield / offer lasting insight；bring serious insight 既错译“持久”又搭配生硬',
      wrongSnippet: 'brings serious insight',
      fixedSnippet: 'yields lasting insight',
      userSentence: 'that sharpens judgment and brings serious insight.',
      correctedSentence: 'that sharpens judgment and yields lasting insight.',
      explanation: '1) 语义偏差：把“持久 lasting”错译成“严肃 serious”；2) 搭配升级：yield insight 远优于 bring。',
      originalSnippet: 'sharpens judgment and yields lasting insight',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        {
          id: 'q-c4-1',
          enabled: true,
          type: 'nuance_contrast',
          typeName: '语域与搭配辨析',
          contextNote: '三句语法皆对 · 考地道度',
          prompt: '表达“跨学科对话往往能产生意想不到的洞察”，最符合正式书面语的一项是：',
          options: [
            'Interdisciplinary dialogue often brings unexpected insights.',
            'Interdisciplinary dialogue often yields unexpected insights.',
            'Interdisciplinary dialogue often makes unexpected insights.'
          ],
          correctOption: 1
        }
      ],
      createdAt: iso(0)
    }
  ];

  const entries = [
    {
      id: 'vault-101',
      passageId: null,
      source: 'The Economist / Climate Policy',
      kind: 'error',
      category: 'idiom',
      tags: ['中式直译', '无灵主语'],
      recurrenceCount: 6,
      mastery: 'weak',
      ruleSummary: '避免通篇以 we / people 做主语，改用现象或政策作无灵主语 + 精准动词（enable / curb / prompt）',
      wrongSnippet: 'With this policy, people can reduce pollution',
      fixedSnippet: 'This policy helps curb pollution',
      userSentence: 'With the new regulation, people can greatly reduce urban air pollution.',
      correctedSentence: 'The new regulation significantly curbs urban air pollution.',
      explanation: '中文偏爱以“人们/我们”作主语，英文正式书面语更常将抽象举措或现象作为主语。',
      originalSnippet: 'Stricter emissions rules have sharply curtailed urban smog.',
      originalAlignment: 'divergent',
      originalMode: 'collapse',
      quizzes: [
        {
          id: 'q-v101-1',
          enabled: true,
          type: 'nuance_contrast',
          typeName: '语域与主语辨析',
          contextNote: '三句语法皆对 · 考无灵主语语感',
          prompt: '以下三句语法均无错误，哪一句最摆脱了中式有灵主语且符合报刊书面语域？',
          options: [
            'With the rise of remote work, people can save a lot of commuting time.',
            'Because remote work rises, we are able to save much commuting time.',
            'The rise of remote work has dramatically cut daily commuting hours.'
          ],
          correctOption: 2
        }
      ],
      lastQuizId: null,
      intervalDays: 1,
      easeFactor: 2.1,
      reps: 1,
      lapses: 1,
      dueAt: iso(-0.1),
      createdAt: iso(-8),
      updatedAt: iso(-1)
    },
    {
      id: 'vault-102',
      passageId: null,
      source: 'Financial Times / Macro Outlook',
      kind: 'error',
      category: 'lexis',
      tags: ['动宾搭配', '万金油动词'],
      recurrenceCount: 5,
      mastery: 'learning',
      ruleSummary: '“导致严重后果”禁用 bring serious result，须用 have / lead to / carry serious consequences',
      wrongSnippet: 'bring serious result',
      fixedSnippet: 'carry serious consequences',
      userSentence: 'Ignoring fiscal deficits will eventually bring serious result to the economy.',
      correctedSentence: 'Ignoring fiscal deficits will eventually carry serious consequences for the economy.',
      explanation: 'consequence 与 carry / bear / entail / lead to 搭配更自然，result 不与 serious 搭配表示负面后果。',
      originalSnippet: 'Prolonged fiscal neglect rarely goes unpunished.',
      originalAlignment: 'divergent',
      originalMode: 'collapse',
      quizzes: [
        {
          id: 'q-v102-1',
          enabled: true,
          type: 'blind_spot',
          typeName: '盲改排雷',
          contextNote: '全新语境 · 不标红错处',
          prompt: '点击下面句子中存在【词汇搭配失误】的词块：',
          chunks: ['Delaying the vaccine rollout', 'could bring serious result', 'for vulnerable communities', 'across rural provinces.'],
          errorIndex: 1,
          answerFix: 'could carry / have serious consequences'
        }
      ],
      lastQuizId: null,
      intervalDays: 3,
      easeFactor: 2.3,
      reps: 2,
      lapses: 0,
      dueAt: iso(-0.2),
      createdAt: iso(-10),
      updatedAt: iso(-3)
    },
    {
      id: 'vault-103',
      passageId: null,
      source: 'Nature / Editorial',
      kind: 'error',
      category: 'grammar',
      tags: ['冠词与单复数', '不可数名词'],
      recurrenceCount: 4,
      mastery: 'learning',
      ruleSummary: 'evidence / progress / equipment / research 均为不可数名词，不可加 a 或直接复数',
      wrongSnippet: 'a strong evidence / many researches',
      fixedSnippet: 'compelling evidence / extensive research',
      userSentence: 'Recent studies provide a strong evidence for this hypothesis.',
      correctedSentence: 'Recent studies provide compelling evidence for this hypothesis.',
      explanation: '英语高频学术不可数名词切忌受中文量词“一条证据/多项研究”影响加不定冠词或 -s。',
      originalSnippet: 'Recent trials furnish compelling evidence in support of the claim.',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        {
          id: 'q-v103-1',
          enabled: true,
          type: 'micro_translate',
          typeName: '微语境盲译',
          contextNote: '无英文骨架 · 检验不可数名词本能',
          prompt: '请将加粗部分译为英文（警惕冠词陷阱）：\n“目前仍缺乏【确凿的证据】证明该疗法长期有效。”',
          expectedKeywords: ['evidence'],
          forbiddenPattern: '\\b(a|an)\\s+\\w*\\s*evidence\\b|\\bevidences\\b',
          modelAnswer: 'conclusive / compelling evidence（不可加 a 或 s）'
        }
      ],
      lastQuizId: null,
      intervalDays: 7,
      easeFactor: 2.35,
      reps: 3,
      lapses: 0,
      dueAt: iso(-0.05),
      createdAt: iso(-14),
      updatedAt: iso(-7)
    },
    {
      id: 'vault-104',
      passageId: null,
      source: 'AI 追问延伸 · The Economist',
      kind: 'discovery',
      category: 'coherence',
      tags: ['逻辑连接词', '让步关系'],
      recurrenceCount: 3,
      mastery: 'weak',
      ruleSummary: 'For all + N. = 书面高级让步（相当于 Despite all...），简洁替代冗长 although 从句',
      wrongSnippet: 'Although it saves much money in the short term, ...',
      fixedSnippet: 'For all its short-term savings, ...',
      userSentence: '由 AI 追问原文句式 For all its short-term savings 延伸收编。',
      correctedSentence: 'For all its short-term savings, the overhaul eroded public trust.',
      explanation: 'For all + 名词短语 是报刊评论极其高频的紧凑让步句首结构。',
      originalSnippet: 'For all its short-term savings, the overhaul eroded public trust.',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        {
          id: 'q-v104-1',
          enabled: true,
          type: 'rule_recall',
          typeName: '延伸句型闪回',
          contextNote: '追问知识点 · 主动提取',
          prompt: '回忆高级让步结构 “For all + N.” 的用法，并用它改写：“Despite its technical brilliance, the film felt emotionally hollow.”',
          modelAnswer: 'For all its technical brilliance, the film felt emotionally hollow.'
        }
      ],
      lastQuizId: null,
      intervalDays: 1,
      easeFactor: 2.2,
      reps: 1,
      lapses: 0,
      dueAt: iso(-0.02),
      createdAt: iso(-5),
      updatedAt: iso(-1)
    },
    {
      id: 'vault-105',
      passageId: null,
      source: 'The Guardian / Urbanism',
      kind: 'error',
      category: 'accuracy',
      tags: ['程度轻重失当', '动词精准度'],
      recurrenceCount: 3,
      mastery: 'mastered',
      ruleSummary: '“缓解 / 减轻”须用 mitigate / alleviate / ease，切勿夸大译成 solve / eliminate',
      wrongSnippet: 'solve the housing shortage',
      fixedSnippet: 'alleviate / ease the housing shortage',
      userSentence: 'Subsidies alone cannot solve the severe housing shortage.',
      correctedSentence: 'Subsidies alone cannot alleviate the acute housing shortage.',
      explanation: '精准传达程度轻重是雅思 TR 高分的关键。',
      originalSnippet: 'Subsidies alone will do little to ease the housing crunch.',
      originalAlignment: 'aligned',
      originalMode: 'merge',
      quizzes: [
        {
          id: 'q-v105-1',
          enabled: true,
          type: 'micro_translate',
          typeName: '微语境盲译',
          contextNote: '精准程度词提取',
          prompt: '请翻译加粗部分：\n“这项税收优惠旨在【缓解小微企业的现金流压力】。”',
          expectedKeywords: ['ease', 'alleviate', 'mitigate', 'relieve'],
          modelAnswer: 'ease / alleviate / mitigate cash-flow pressure on small businesses'
        }
      ],
      lastQuizId: null,
      intervalDays: 15,
      easeFactor: 2.5,
      reps: 4,
      lapses: 0,
      dueAt: iso(4),
      createdAt: iso(-20),
      updatedAt: iso(-5)
    },
    {
      id: 'vault-106',
      passageId: null,
      source: 'Wired / Design Review',
      kind: 'error',
      category: 'lexis',
      tags: ['介词固定搭配', '词性误用'],
      recurrenceCount: 4,
      mastery: 'learning',
      ruleSummary: 'lack 作动词直接及物（lack sth.），作名词时才接 of（a lack of sth.）',
      wrongSnippet: 'Many graduates lack of practical skills',
      fixedSnippet: 'Many graduates lack practical skills',
      userSentence: 'Early prototypes often lack of intuitive navigation.',
      correctedSentence: 'Early prototypes often lack intuitive navigation.',
      explanation: '动词 lack 后直接接宾语，不能混用名词短语 a lack of 的介词 of。',
      originalSnippet: 'First-generation tools rarely boast intuitive navigation.',
      originalAlignment: 'divergent',
      originalMode: 'collapse',
      quizzes: [
        {
          id: 'q-v106-1',
          enabled: true,
          type: 'blind_spot',
          typeName: '盲改排雷',
          contextNote: '全新语境 · 词性陷阱',
          prompt: '点击下面句子中存在【词性与介词混用】的词块：',
          chunks: ['Without sustained mentoring,', 'junior analysts often', 'lack of the confidence', 'to challenge flawed assumptions.'],
          errorIndex: 2,
          answerFix: 'lack the confidence（动词 lack 直接及物）'
        }
      ],
      lastQuizId: null,
      intervalDays: 4,
      easeFactor: 2.3,
      reps: 2,
      lapses: 0,
      dueAt: iso(2),
      createdAt: iso(-9),
      updatedAt: iso(-2)
    }
  ];

  return { passages, chatMessages, candidates, entries };
}
