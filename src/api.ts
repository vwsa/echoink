import type {
  AnalyticsData,
  AppSettings,
  BootstrapResponse,
  Candidate,
  ChatMessage,
  Passage,
  QuizItem,
  Rating,
  VaultEntry
} from './types';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: () => request<BootstrapResponse>('/api/bootstrap'),

  getSettings: () => request<AppSettings>('/api/settings'),
  saveSettings: (payload: Record<string, unknown>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testSettings: (payload: Record<string, unknown>) =>
    request<{ ok: boolean; message: string }>('/api/settings/test', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  createPassage: (payload: {
    title: string;
    level?: string;
    englishOriginal: string;
    aiChinese?: string;
    autoTranslate?: boolean;
  }) =>
    request<{ passage: Passage; demoMode: boolean }>('/api/passages', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updatePassage: (id: string, patch: Partial<Passage>) =>
    request<Passage>(`/api/passages/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deletePassage: (id: string) => request<{ ok: boolean }>(`/api/passages/${id}`, { method: 'DELETE' }),

  translatePassage: (id: string) =>
    request<{ passage: Passage; demoMode: boolean }>(`/api/passages/${id}/translate`, {
      method: 'POST'
    }),

  gradePassage: (id: string, userDraft: string) =>
    request<{
      passage: Passage;
      candidates: Candidate[];
      newCandidates: Candidate[];
      demoMode: boolean;
    }>(`/api/passages/${id}/grade`, {
      method: 'POST',
      body: JSON.stringify({ userDraft })
    }),

  getChat: (passageId: string) => request<ChatMessage[]>(`/api/passages/${passageId}/chat`),

  sendChat: (passageId: string, question: string) =>
    request<{
      userMessage: ChatMessage;
      aiMessage: ChatMessage;
      messages: ChatMessage[];
      demoMode: boolean;
    }>(`/api/passages/${passageId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ question })
    }),

  captureDiscovery: (messageId: string, passageId: string, discovery: Partial<Candidate>) =>
    request<{ candidate: Candidate; candidates: Candidate[] }>(`/api/chat/${messageId}/capture`, {
      method: 'POST',
      body: JSON.stringify({ passageId, discovery })
    }),

  updateCandidate: (id: string, patch: Partial<Candidate>) =>
    request<Candidate>(`/api/candidates/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  generateQuizVariant: (candidateId: string) =>
    request<{ candidate: Candidate; quiz: QuizItem; demoMode: boolean }>(
      `/api/candidates/${candidateId}/generate-quiz`,
      { method: 'POST' }
    ),

  commitCandidate: (candidateId: string) =>
    request<{
      entry: VaultEntry;
      splitEntry: VaultEntry | null;
      candidates: Candidate[];
      entries: VaultEntry[];
      analytics: AnalyticsData;
    }>(`/api/candidates/${candidateId}/commit`, { method: 'POST' }),

  reviewEntry: (entryId: string, rating: Rating, quizId?: string) =>
    request<{
      entry: VaultEntry;
      entries: VaultEntry[];
      analytics: AnalyticsData;
    }>(`/api/entries/${entryId}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating, quizId })
    }),

  deleteEntry: (entryId: string) =>
    request<{ entries: VaultEntry[]; analytics: AnalyticsData }>(`/api/entries/${entryId}`, {
      method: 'DELETE'
    }),

  exportAll: () => request<Record<string, unknown>>('/api/export'),
  importAll: (payload: unknown) =>
    request<{
      ok: boolean;
      passages: Passage[];
      candidates: Candidate[];
      entries: VaultEntry[];
      analytics: AnalyticsData;
    }>('/api/import', { method: 'POST', body: JSON.stringify(payload) })
};
