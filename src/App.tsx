import { useEffect, useMemo, useState } from 'react';
import { Monitor, Moon, Settings, Sun } from 'lucide-react';
import { api } from './api';
import type {
  AnalyticsData,
  AppSettings,
  Candidate,
  ChatMessage,
  Passage,
  ThemeMode,
  VaultEntry
} from './types';
import { StudioView } from './components/StudioView';
import { DistillView } from './components/DistillView';
import { ReviewView } from './components/ReviewView';
import { VaultView } from './components/VaultView';
import { SettingsModal } from './components/SettingsModal';
import { NewPassageModal } from './components/NewPassageModal';

type TabId = 'studio' | 'distill' | 'review' | 'vault';

function getStoredTheme(): ThemeMode {
  const saved = localStorage.getItem('echoink-theme');
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'light';
}

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(getStoredTheme);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  const [activeTab, setActiveTab] = useState<TabId>('studio');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [passages, setPassages] = useState<Passage[]>([]);
  const [activePassageId, setActivePassageId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // Review session filter state
  const [customReviewIds, setCustomReviewIds] = useState<string[] | null>(null);
  const [reviewFilterLabel, setReviewFilterLabel] = useState<string | null>(null);

  // Modals & Toast
  const [showSettings, setShowSettings] = useState(false);
  const [showNewPassage, setShowNewPassage] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  function showToast(msg: string) {
    setToastMsg(msg);
  }

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    localStorage.setItem('echoink-theme', themeMode);
  }, [themeMode]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  async function loadAll() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.bootstrap();
      setPassages(data.passages);
      setActivePassageId(prev => prev && data.passages.some(p => p.id === prev) ? prev : data.passages[0]?.id || null);
      setCandidates(data.candidates);
      setSelectedCandidateId(data.candidates.find(c => c.status === 'pending')?.id || data.candidates[0]?.id || null);
      setEntries(data.entries);
      setChatMessages(data.chatMessages);
      setAnalytics(data.analytics);
      setSettings(data.settings);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '无法连接本地服务');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const effectiveTheme = themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;
  const activePassage = passages.find(p => p.id === activePassageId) || passages[0] || null;
  const pendingCount = candidates.filter(c => c.status === 'pending').length;

  const dueIds = useMemo(() => entries.filter(e => e.isDue).map(e => e.id), [entries]);
  const activeReviewIds = customReviewIds ?? dueIds;

  async function handleSelectPassage(id: string) {
    setActivePassageId(id);
    try {
      const msgs = await api.getChat(id);
      setChatMessages(msgs);
    } catch {
      setChatMessages([]);
    }
  }

  function cycleTheme() {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(themeMode) + 1) % order.length];
    setThemeMode(next);
    const labels: Record<ThemeMode, string> = {
      light: '外观：浅色模式',
      dark: '外观：深色模式',
      system: '外观：跟随系统'
    };
    showToast(labels[next]);
  }

  const themeTitle =
    themeMode === 'light'
      ? '当前：浅色模式（点击切换深色）'
      : themeMode === 'dark'
      ? '当前：深色模式（点击切换跟随系统）'
      : '当前：跟随系统（点击切换浅色）';

  return (
    <div className={`bh-shell ${effectiveTheme === 'dark' ? 'bh-theme-dark' : 'bh-theme-light'}`}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Clean Nordic × Bauhaus Header */}
        <header className="bh-card overflow-hidden">
          <div className="px-5 py-3.5 flex items-center justify-between gap-4 border-b bh-divider">
            <div className="flex items-center gap-3.5">
              <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden="true" className="shrink-0">
                <rect x="0.75" y="0.75" width="28.5" height="28.5" rx="5" stroke="var(--bh-ink)" strokeWidth="1.2" />
                <rect x="5" y="5" width="8" height="8" rx="1.5" fill="var(--bh-red)" />
                <circle cx="21" cy="9" r="4" fill="var(--bh-blue)" />
                <path d="M5 24.5L13 16L25 24.5H5Z" fill="var(--bh-ochre)" />
              </svg>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-sm font-bold tracking-[0.14em] uppercase leading-none">ECHOINK</h1>
                  <span className="text-xs bh-muted font-mono">/ 回译工坊</span>
                  {settings && (
                    <span
                      className="text-xs font-mono px-1.5 py-0.5 rounded-[4px] border bh-divider"
                      style={{ color: settings.liveMode ? 'var(--bh-green)' : 'var(--bh-muted)' }}
                    >
                      {settings.liveMode ? 'LIVE AI' : 'DEMO'}
                    </span>
                  )}
                </div>
                <p className="text-xs bh-muted mt-1">
                  经典回译 · 雅思诊断 · AI 追问探索 · 反推论间隔复习
                </p>
              </div>
            </div>

            {/* Far Top-Right Compact Icon Utilities */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setShowSettings(true)}
                className="bh-btn w-8 h-8 flex items-center justify-center"
                title="模型接口配置与数据备份"
                aria-label="模型配置与备份"
              >
                <Settings size={15} />
              </button>
              <button
                onClick={cycleTheme}
                className="bh-btn w-8 h-8 flex items-center justify-center"
                title={themeTitle}
                aria-label="切换浅色、深色或跟随系统外观"
              >
                {themeMode === 'light' ? (
                  <Sun size={15} />
                ) : themeMode === 'dark' ? (
                  <Moon size={15} />
                ) : (
                  <Monitor size={15} />
                )}
              </button>
            </div>
          </div>

          {/* Indexed 01–04 Navigation Strip */}
          <nav className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x bh-divider">
            {(
              [
                { id: 'studio', num: '01', label: '翻译工坊与追问' },
                { id: 'distill', num: '02', label: '条目提炼台', badge: pendingCount, badgeTone: 'neutral' },
                { id: 'review', num: '03', label: '间隔复习', badge: dueIds.length, badgeTone: 'error' },
                { id: 'vault', num: '04', label: '知识库与统计' }
              ] as const
            ).map(tab => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className="px-4 py-3 text-left transition flex items-center justify-between cursor-pointer"
                  style={{
                    background: isActive ? 'var(--bh-subtle)' : 'var(--bh-card)',
                    color: isActive ? 'var(--bh-ink)' : 'var(--bh-muted)',
                    boxShadow: isActive ? 'inset 0 -2px 0 var(--bh-ink)' : 'none'
                  }}
                >
                  <div>
                    <div className="text-xs font-mono bh-muted">{tab.num}</div>
                    <div className="text-xs font-semibold tracking-wide mt-0.5">{tab.label}</div>
                  </div>
                  {'badge' in tab && tab.badge > 0 && (
                    <span
                      className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-[4px] border ${
                        tab.badgeTone === 'error' ? 'bh-tint-error' : 'bh-divider'
                      }`}
                      style={tab.badgeTone === 'error' ? { color: 'var(--bh-red)' } : undefined}
                    >
                      {String(tab.badge).padStart(2, '0')}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main View */}
        {loading ? (
          <div className="bh-card p-10 text-center text-xs font-mono bh-muted">LOADING LOCAL WORKSPACE...</div>
        ) : errorMsg ? (
          <div className="bh-card p-8 text-center space-y-3">
            <div className="text-sm font-semibold" style={{ color: 'var(--bh-red)' }}>
              {errorMsg}
            </div>
            <button onClick={loadAll} className="bh-btn px-4 py-1.5 text-xs font-mono">
              重试连接
            </button>
          </div>
        ) : (
          <main className="bh-fade">
            {activeTab === 'studio' && activePassage && (
              <StudioView
                passages={passages}
                activePassage={activePassage}
                candidates={candidates}
                chatMessages={chatMessages}
                pendingCount={pendingCount}
                onSelectPassage={handleSelectPassage}
                onPassageUpdated={updated =>
                  setPassages(prev => prev.map(p => (p.id === updated.id ? updated : p)))
                }
                onGraded={(updated, allCandidates) => {
                  setPassages(prev => prev.map(p => (p.id === updated.id ? updated : p)));
                  setCandidates(allCandidates);
                  const firstPending = allCandidates.find(c => c.status === 'pending');
                  if (firstPending) setSelectedCandidateId(firstPending.id);
                }}
                onChatUpdated={msgs => setChatMessages(msgs)}
                onDiscoveryCaptured={(allCandidates, msgId) => {
                  setCandidates(allCandidates);
                  setSelectedCandidateId(allCandidates[0]?.id || null);
                  setChatMessages(prev => prev.map(m => (m.id === msgId ? { ...m, captured: true } : m)));
                }}
                onOpenNewPassage={() => setShowNewPassage(true)}
                onGotoDistill={candId => {
                  if (candId) setSelectedCandidateId(candId);
                  setActiveTab('distill');
                }}
                onToast={showToast}
              />
            )}

            {activeTab === 'distill' && (
              <DistillView
                candidates={candidates}
                selectedId={selectedCandidateId}
                onSelectId={setSelectedCandidateId}
                onCandidateUpdated={updated =>
                  setCandidates(prev => prev.map(c => (c.id === updated.id ? updated : c)))
                }
                onCommitted={(nextCandidates, nextEntries, nextAnalytics) => {
                  setCandidates(nextCandidates);
                  setEntries(nextEntries);
                  setAnalytics(nextAnalytics);
                }}
                onToast={showToast}
              />
            )}

            {activeTab === 'review' && (
              <ReviewView
                entries={entries}
                queueIds={activeReviewIds}
                filterLabel={reviewFilterLabel}
                onClearFilter={() => {
                  setCustomReviewIds(null);
                  setReviewFilterLabel(null);
                }}
                onReviewed={(nextEntries, nextAnalytics) => {
                  setEntries(nextEntries);
                  setAnalytics(nextAnalytics);
                }}
                onGotoVault={() => setActiveTab('vault')}
                onToast={showToast}
              />
            )}

            {activeTab === 'vault' && analytics && (
              <VaultView
                entries={entries}
                analytics={analytics}
                onStartDrill={(ids, label) => {
                  setCustomReviewIds(ids);
                  setReviewFilterLabel(label);
                  setActiveTab('review');
                }}
                onEntriesUpdated={(nextEntries, nextAnalytics) => {
                  setEntries(nextEntries);
                  setAnalytics(nextAnalytics);
                }}
                onToast={showToast}
              />
            )}
          </main>
        )}
      </div>

      {/* Toast */}
      {toastMsg && (
        <div
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-mono rounded-md shadow-md flex items-center gap-2.5 bh-fade"
          style={{ background: 'var(--bh-ink)', color: 'var(--bh-card)' }}
        >
          <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--bh-ochre)' }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Modals */}
      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSaved={setSettings}
          onImported={loadAll}
          onToast={showToast}
        />
      )}

      {showNewPassage && (
        <NewPassageModal
          onClose={() => setShowNewPassage(false)}
          onCreated={(passage, demoMode) => {
            setPassages(prev => [passage, ...prev]);
            setActivePassageId(passage.id);
            setChatMessages([]);
            showToast(
              demoMode
                ? '已导入新选段（演示模式；配置 API Key 可获真实 AI 中译）'
                : '已导入新选段并生成 AI 参考中文'
            );
          }}
          onToast={showToast}
        />
      )}
    </div>
  );
}
