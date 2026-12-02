import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../api';
import { CATEGORIES, type AnalyticsData, type CategoryId, type VaultEntry } from '../types';
import { KindMarker } from './KindMarker';

interface Props {
  entries: VaultEntry[];
  analytics: AnalyticsData;
  onStartDrill: (ids: string[], label: string) => void;
  onEntriesUpdated: (entries: VaultEntry[], analytics: AnalyticsData) => void;
  onToast: (msg: string) => void;
}

export function VaultView({ entries, analytics, onStartDrill, onEntriesUpdated, onToast }: Props) {
  const [chartMode, setChartMode] = useState<'tag' | 'category'>('tag');
  const [filterKind, setFilterKind] = useState<'all' | 'error' | 'discovery'>('all');
  const [filterCat, setFilterCat] = useState<'all' | CategoryId>('all');
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recurrence' | 'due' | 'mastery'>('recurrence');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  let list = entries.slice();
  if (filterKind !== 'all') list = list.filter(v => v.kind === filterKind);
  if (filterCat !== 'all') list = list.filter(v => v.category === filterCat);
  if (filterTag) list = list.filter(v => v.tags.includes(filterTag));
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(
      v =>
        v.wrongSnippet.toLowerCase().includes(q) ||
        v.fixedSnippet.toLowerCase().includes(q) ||
        v.ruleSummary.toLowerCase().includes(q) ||
        v.tags.some(t => t.toLowerCase().includes(q))
    );
  }

  if (sortBy === 'recurrence') list.sort((a, b) => b.recurrenceCount - a.recurrenceCount);
  else if (sortBy === 'due') list.sort((a, b) => a.dueInDays - b.dueInDays);
  else {
    const order = { weak: 0, learning: 1, mastered: 2 };
    list.sort((a, b) => order[a.mastery] - order[b.mastery]);
  }

  const maxChartVal =
    chartMode === 'tag'
      ? Math.max(1, ...analytics.tagList.slice(0, 6).map(x => x.count))
      : Math.max(1, ...analytics.catList.map(x => x.count));

  const maxLoad = Math.max(4, ...analytics.forecast7d.map(s => s.count));

  async function handleDelete(id: string) {
    try {
      const res = await api.deleteEntry(id);
      onEntriesUpdated(res.entries, res.analytics);
      onToast('已删除该条目');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '删除失败');
    }
  }

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bh-card p-4">
          <div className="text-xs font-mono bh-muted uppercase">DUE TODAY</div>
          <div className="text-3xl font-bold font-mono tabular-nums mt-1.5" style={{ color: 'var(--bh-red)' }}>
            {String(analytics.dueToday).padStart(2, '0')}
          </div>
          <div className="text-xs bh-muted mt-1">今日到期复习</div>
        </div>
        <div className="bh-card p-4">
          <div className="text-xs font-mono bh-muted uppercase">TOTAL ENTRIES</div>
          <div className="text-3xl font-bold font-mono tabular-nums mt-1.5">
            {String(analytics.totalEntries).padStart(2, '0')}
          </div>
          <div className="text-xs font-mono bh-muted mt-1">
            ■ {analytics.errorCount} 错题 · ▲ {analytics.discoveryCount} 延伸
          </div>
        </div>
        <div className="bh-card p-4">
          <div className="text-xs font-mono bh-muted uppercase">MASTERED</div>
          <div className="text-3xl font-bold font-mono tabular-nums mt-1.5" style={{ color: 'var(--bh-green)' }}>
            {String(analytics.mastered).padStart(2, '0')}
          </div>
          <div className="text-xs bh-muted mt-1">已稳定内化</div>
        </div>
        <div className="bh-card p-4">
          <div className="text-xs font-mono bh-muted uppercase">TOP RECURRENCE</div>
          <div className="text-sm font-bold mt-2 truncate" style={{ color: 'var(--bh-ochre)' }}>
            #{analytics.topTag.name}
          </div>
          <div className="text-xs font-mono bh-muted mt-1.5">累计复发 {analytics.topTag.count} 次</div>
        </div>
      </div>

      {/* Analytics Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bh-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bh-divider pb-3">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider bh-muted">FREQUENCY LEDGER</div>
              <h2 className="text-sm font-semibold mt-0.5">错因与标签复发排行（点击条形筛选）</h2>
            </div>
            <div className="flex border bh-divider rounded-md p-0.5 text-xs font-mono" style={{ background: 'var(--bh-subtle)' }}>
              <button
                onClick={() => setChartMode('tag')}
                className="px-2.5 py-1 rounded-[4px] cursor-pointer"
                style={chartMode === 'tag' ? { background: 'var(--bh-card)', fontWeight: 600 } : { color: 'var(--bh-muted)' }}
              >
                TAG
              </button>
              <button
                onClick={() => setChartMode('category')}
                className="px-2.5 py-1 rounded-[4px] cursor-pointer"
                style={chartMode === 'category' ? { background: 'var(--bh-card)', fontWeight: 600 } : { color: 'var(--bh-muted)' }}
              >
                CATEGORY
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {chartMode === 'tag'
              ? analytics.tagList.slice(0, 6).map((t, idx) => {
                  const pct = Math.round((t.count / maxChartVal) * 100);
                  const isSel = filterTag === t.name;
                  const barColor = idx === 0 ? 'var(--bh-red)' : idx === 1 ? 'var(--bh-ochre)' : 'var(--bh-blue)';
                  return (
                    <button
                      key={t.name}
                      onClick={() => {
                        setFilterTag(prev => (prev === t.name ? null : t.name));
                        setFilterCat('all');
                      }}
                      className="w-full text-left p-2 rounded-md transition cursor-pointer"
                      style={isSel ? { background: 'var(--bh-subtle)', outline: '1px solid var(--bh-ink)' } : undefined}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium">#{t.name}</span>
                        <span className="font-mono font-bold tabular-nums">{t.count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bh-secondary)' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor }} />
                      </div>
                    </button>
                  );
                })
              : analytics.catList.map(c => {
                  const meta = CATEGORIES[c.id];
                  const pct = Math.round((c.count / maxChartVal) * 100);
                  const isSel = filterCat === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setFilterCat(prev => (prev === c.id ? 'all' : c.id));
                        setFilterTag(null);
                      }}
                      className="w-full text-left p-2 rounded-md transition cursor-pointer"
                      style={isSel ? { background: 'var(--bh-subtle)', outline: '1px solid var(--bh-ink)' } : undefined}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-mono">
                          {meta.code} <span className="font-sans">{meta.name}</span>
                        </span>
                        <span className="font-mono font-bold tabular-nums">{c.count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bh-secondary)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, background: `var(${meta.colorVar})` }}
                        />
                      </div>
                    </button>
                  );
                })}
          </div>
        </div>

        {/* 7-Day Ebbinghaus Forecast */}
        <div className="lg:col-span-5 bh-card p-5 flex flex-col justify-between gap-4">
          <div className="border-b bh-divider pb-3">
            <div className="text-xs font-mono uppercase tracking-wider bh-muted">7-DAY SCHEDULE</div>
            <h2 className="text-sm font-semibold mt-0.5">艾宾浩斯未来复习负荷</h2>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-36 pt-3">
            {analytics.forecast7d.map(s => {
              const hPct = s.count === 0 ? 8 : Math.max(16, Math.round((s.count / maxLoad) * 100));
              return (
                <div key={s.day} className="flex flex-col items-center justify-end h-full gap-1.5 font-mono">
                  <span
                    className={`text-xs tabular-nums ${s.active ? 'font-bold' : 'bh-muted'}`}
                    style={s.active ? { color: 'var(--bh-red)' } : undefined}
                  >
                    {s.count}
                  </span>
                  <div
                    className="w-full max-w-[24px] rounded-t-[4px]"
                    style={{
                      height: `${hPct}%`,
                      background: s.active ? 'var(--bh-red)' : 'var(--bh-ink)',
                      opacity: s.active ? 1 : s.count === 0 ? 0.1 : 0.25
                    }}
                  />
                  <span className="text-xs bh-muted">{s.day}</span>
                </div>
              );
            })}
          </div>

          <div className="border-t bh-divider pt-3 flex items-center justify-between text-xs">
            <span className="font-mono bh-muted">TARGET WEAKNESS</span>
            <button
              onClick={() => {
                const top = analytics.topTag.name;
                const ids = entries.filter(v => v.tags.includes(top)).map(v => v.id);
                onStartDrill(ids.length ? ids : entries.slice(0, 4).map(v => v.id), `#${top}`);
              }}
              className="bh-btn-solid px-3 py-1.5 text-xs font-mono"
            >
              突击 #{analytics.topTag.name} →
            </button>
          </div>
        </div>
      </div>

      {/* Entry Ledger */}
      <div className="bh-card overflow-hidden">
        <div className="p-4 border-b bh-divider flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex border bh-divider rounded-md p-0.5 font-mono" style={{ background: 'var(--bh-subtle)' }}>
              {(
                [
                  { id: 'all', label: 'ALL' },
                  { id: 'error', label: '■ 错题' },
                  { id: 'discovery', label: '▲ 延伸' }
                ] as const
              ).map(k => (
                <button
                  key={k.id}
                  onClick={() => setFilterKind(k.id)}
                  className="px-2.5 py-1 rounded-[4px] cursor-pointer"
                  style={filterKind === k.id ? { background: 'var(--bh-card)', fontWeight: 600 } : { color: 'var(--bh-muted)' }}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <select
              value={filterCat}
              onChange={e => {
                setFilterCat(e.target.value as 'all' | CategoryId);
                setFilterTag(null);
              }}
              className="bh-inset px-2.5 py-1 text-xs"
            >
              <option value="all">全部分类</option>
              {Object.values(CATEGORIES).map(c => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索词块 / 规律 / 标签..."
              className="bh-inset px-2.5 py-1 text-xs w-44 focus:outline-none"
            />

            {filterTag && (
              <span
                className="border rounded-md bh-tint-warning px-2.5 py-1 font-mono flex items-center gap-1.5"
                style={{ color: 'var(--bh-ochre)' }}
              >
                #{filterTag}
                <button onClick={() => setFilterTag(null)} className="cursor-pointer">
                  ×
                </button>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(filterTag || filterCat !== 'all' || filterKind !== 'all' || search.trim()) && list.length > 0 && (
              <button
                onClick={() => {
                  const lbl = filterTag
                    ? `#${filterTag}`
                    : filterKind === 'discovery'
                    ? '追问延伸'
                    : filterCat !== 'all'
                    ? CATEGORIES[filterCat].name
                    : '筛选集合';
                  onStartDrill(
                    list.map(v => v.id),
                    lbl
                  );
                }}
                className="bh-btn-primary px-3 py-1 font-mono"
              >
                专项突击 ({list.length}) →
              </button>
            )}

            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as 'recurrence' | 'due' | 'mastery')}
              className="bh-inset px-2.5 py-1 text-xs font-mono"
            >
              <option value="recurrence">SORT: 复发次数 ↓</option>
              <option value="due">SORT: 到期时间 ↑</option>
              <option value="mastery">SORT: 薄弱优先 ↑</option>
            </select>
          </div>
        </div>

        <div className="divide-y bh-divider">
          {list.length === 0 && (
            <div className="p-8 text-center text-xs bh-muted">当前筛选条件下暂无条目</div>
          )}

          {list.map(v => {
            const c = CATEGORIES[v.category];
            const isExp = !!expanded[v.id];
            return (
              <div key={v.id} className={`p-4 space-y-2 ${v.kind === 'discovery' ? 'bh-accent-primary' : 'bh-accent-error'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindMarker kind={v.kind} />
                    <span className="bh-muted">/ {c.code}</span>
                    {v.tags.map(t => (
                      <span key={t} className="bh-inset px-2 py-0.5 bh-muted">
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold" style={{ color: 'var(--bh-ochre)' }}>
                      ×{v.recurrenceCount}
                    </span>
                    <span
                      className={v.isDue ? 'font-bold' : 'bh-muted'}
                      style={v.isDue ? { color: 'var(--bh-red)' } : undefined}
                    >
                      {v.isDue ? 'DUE TODAY' : `IN ${v.dueInDays}D`}
                    </span>
                  </div>
                </div>

                <div className="text-sm leading-6">
                  <span className="line-through" style={{ color: 'var(--bh-red)' }}>
                    ✕ {v.wrongSnippet}
                  </span>
                  <span className="mx-2 bh-muted">→</span>
                  <span className="font-semibold" style={{ color: 'var(--bh-green)' }}>
                    ✓ {v.fixedSnippet}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="bh-muted">{v.ruleSummary}</p>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      onClick={() => setExpanded(prev => ({ ...prev, [v.id]: !prev[v.id] }))}
                      className="font-mono underline underline-offset-4 hover:opacity-75 cursor-pointer"
                    >
                      {isExp ? 'HIDE [-]' : 'DETAIL [+]'}
                    </button>
                    <button
                      onClick={() => handleDelete(v.id)}
                      className="bh-muted hover:opacity-80 cursor-pointer"
                      title="删除条目"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {isExp && (
                  <div className="mt-2 pt-3 border-t bh-divider text-xs space-y-1.5 leading-5">
                    <div className="font-mono bh-muted">SOURCE: {v.source}</div>
                    {v.userSentence && (
                      <div>
                        <span className="font-mono" style={{ color: 'var(--bh-red)' }}>
                          ORIG:
                        </span>{' '}
                        {v.userSentence}
                      </div>
                    )}
                    {v.correctedSentence && (
                      <div>
                        <span className="font-mono" style={{ color: 'var(--bh-green)' }}>
                          FIX :
                        </span>{' '}
                        {v.correctedSentence}
                      </div>
                    )}
                    {v.originalSnippet && <div className="italic">“{v.originalSnippet}”</div>}
                    <div className="font-mono bh-muted">
                      DRILLS: {v.quizzes.length} 变体题 · 下一题型：{v.nextQuiz.typeName}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
