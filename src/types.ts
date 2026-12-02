export type CategoryId = 'grammar' | 'lexis' | 'idiom' | 'coherence' | 'accuracy';
export type EntryKind = 'error' | 'discovery';
export type ThemeMode = 'light' | 'dark' | 'system';
export type Rating = 'again' | 'hard' | 'good' | 'easy';
export type QuizType = 'blind_spot' | 'micro_translate' | 'nuance_contrast' | 'rule_recall';

export interface CategoryMeta {
  id: CategoryId;
  code: string;
  name: string;
  colorVar: string;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  grammar: { id: 'grammar', code: 'GRA', name: '语法精确度', colorVar: '--bh-red' },
  lexis: { id: 'lexis', code: 'LR', name: '词汇与搭配', colorVar: '--bh-blue' },
  idiom: { id: 'idiom', code: 'STY', name: '地道度与语域', colorVar: '--bh-ochre' },
  coherence: { id: 'coherence', code: 'CC', name: '逻辑与衔接', colorVar: '--bh-slate' },
  accuracy: { id: 'accuracy', code: 'TR', name: '译意偏差', colorVar: '--bh-plum' }
};

export interface IeltsScoreDetail {
  score: number;
  note: string;
}

export interface IeltsEvaluation {
  overall: number;
  tr: IeltsScoreDetail;
  cc: IeltsScoreDetail;
  lr: IeltsScoreDetail;
  gra: IeltsScoreDetail;
}

export interface HighlightSpan {
  candidateId: string;
  phrase: string;
  category: CategoryId;
}

export interface Passage {
  id: string;
  title: string;
  level: string;
  englishOriginal: string;
  aiChinese: string;
  userDraft: string;
  isGraded: boolean;
  ielts: IeltsEvaluation | null;
  highlights: HighlightSpan[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizItem {
  id: string;
  enabled: boolean;
  type: QuizType;
  typeName: string;
  contextNote: string;
  prompt: string;
  chunks?: string[];
  errorIndex?: number;
  answerFix?: string;
  expectedKeywords?: string[];
  forbiddenPattern?: string;
  modelAnswer?: string;
  options?: string[];
  correctOption?: number;
}

export interface Candidate {
  id: string;
  passageId: string | null;
  kind: EntryKind;
  status: 'pending' | 'saved' | 'ignored';
  category: CategoryId;
  tags: string[];
  recurrenceCount: number;
  ruleSummary: string;
  wrongSnippet: string;
  fixedSnippet: string;
  userSentence: string;
  correctedSentence: string;
  explanation: string;
  originalSnippet: string;
  originalAlignment: 'aligned' | 'divergent';
  originalMode: 'collapse' | 'split' | 'hide' | 'merge';
  quizzes: QuizItem[];
  createdAt?: string;
}

export interface SchedulePreview {
  again: { label: string; days: number };
  hard: { label: string; days: number };
  good: { label: string; days: number };
  easy: { label: string; days: number };
}

export interface VaultEntry {
  id: string;
  passageId: string | null;
  source: string;
  kind: EntryKind;
  category: CategoryId;
  tags: string[];
  recurrenceCount: number;
  mastery: 'weak' | 'learning' | 'mastered';
  ruleSummary: string;
  wrongSnippet: string;
  fixedSnippet: string;
  userSentence: string;
  correctedSentence: string;
  explanation: string;
  originalSnippet: string;
  originalAlignment: 'aligned' | 'divergent';
  originalMode: string;
  quizzes: QuizItem[];
  lastQuizId: string | null;
  intervalDays: number;
  easeFactor: number;
  reps: number;
  lapses: number;
  dueAt: string;
  isDue: boolean;
  dueInDays: number;
  nextQuiz: QuizItem;
  schedulePreview: SchedulePreview;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  passageId: string;
  role: 'user' | 'ai';
  text: string;
  discovery: Partial<Candidate> | null;
  captured: boolean;
  createdAt: string;
}

export interface AnalyticsData {
  dueToday: number;
  totalEntries: number;
  errorCount: number;
  discoveryCount: number;
  mastered: number;
  topTag: { name: string; count: number };
  tagList: { name: string; count: number }[];
  catList: { id: CategoryId; count: number }[];
  forecast7d: { day: string; count: number; active: boolean }[];
}

export interface AppSettings {
  provider: 'openai' | 'gemini';
  openaiBaseUrl: string;
  openaiModel: string;
  openaiHasKey: boolean;
  openaiKeyMasked: string;
  geminiModel: string;
  geminiHasKey: boolean;
  geminiKeyMasked: string;
  liveMode: boolean;
}

export interface BootstrapResponse {
  passages: Passage[];
  candidates: Candidate[];
  entries: VaultEntry[];
  chatMessages: ChatMessage[];
  analytics: AnalyticsData;
  settings: AppSettings;
}
