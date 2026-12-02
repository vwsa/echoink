import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../api';
import { CATEGORIES, type AnalyticsData, type Candidate, type CategoryId, type VaultEntry } from '../types';
import { KindMarker } from './KindMarker';

interface Props {
  candidates: Candidate[];
  selectedId: string | null;
  onSelectId: (id: string) => void;
  onCandidateUpdated: (c: Candidate) => void;
  onCommitted: (candidates: Candidate[], entries: VaultEntry[], analytics: AnalyticsData) => void;
  onToast: (msg: string) => void;
}

export function DistillView({
  candidates,
  selectedId,
  onSelectId,
  onCandidateUpdated,
  onCommitted,
  onToast
}: Props) {
  const selected = candidates.find(c => c.id === selectedId) || candidates[0] || null;

  const [previewBack, setPreviewBack] = useState(false);
  const [showCtx, setShowCtx] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [savingAll, setSavingAll] = useState(false);

  // Local controlled draft for text inputs so typing feels instant
  const [wrongSnippet, setWrongSnippet] = useState('');
  const [fixedSnippet, setFixedSnippet] = useState('');
  const [ruleSummary, setRuleSummary] = useState('');

  useEffect(() => {
    if (!selected) return;
    setWrongSnippet(selected.wrongSnippet);
    setFixedSnippet(selected.fixedSnippet);
    setRuleSummary(selected.ruleSummary);
    setPreviewBack(false);
    setAddingTag(false);
    setNewTagText('');
  }, [selected?.id]);

  if (!selected) {
    return (
      <div className="bh-card p-10 text-center space-y-2">
        <div className="text-sm font-semibold">暂无待提炼条目</div>
        <p className="text-xs bh-muted">在「01 翻译工坊」完成雅思诊断或在 AI 追问中点击收编后，候选条目会自动汇聚到这里。</p>
      </div>
    );
  }

  const cat = CATEGORIES[selected.category];

  async function patchSelected(patch: Partial<Candidate>) {
    if (!selected) return;
    const optimistic = { ...selected, ...patch };
    onCandidateUpdated(optimistic);
    try {
      const saved = await api.updateCandidate(selected.id, patch);
      onCandidateUpdated(saved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '更新失败');
    }
  }

  async function handleBlurFields() {
    if (
      wrongSnippet === selected.wrongSnippet &&
      fixedSnippet === selected.fixedSnippet &&
      ruleSummary === selected.ruleSummary
    ) {
      return;
    }
    await patchSelected({ wrongSnippet, fixedSnippet, ruleSummary });
  }

  async function handleAddTag() {
    const t = newTagText.trim().replace(/^#/, '');
    if (!t) {
      setAddingTag(false);
      return;
    }
    if (!selected.tags.includes(t)) {
      await patchSelected({ tags: [...selected.tags, t] });
    }
    setNewTagText('');
    setAddingTag(false);
  }

  async function handleGenerateVariant() {
    setGeneratingQuiz(true);
    try {
      await handleBlurFields();
      const res = await api.generateQuizVariant(selected.id);
      onCandidateUpdated(res.candidate);
      onToast(res.demoMode ? '已生成 1 道演示变体题' : 'AI 已生成 1 道全新语境反推论变体题');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '生成题目失败');
    } finally {
      setGeneratingQuiz(false);
    }
  }

  async function handleCommit() {
    setCommitting(true);
    try {
      await handleBlurFields();
      const res = await api.commitCandidate(selected.id);
      onCommitted(res.candidates, res.entries, res.analytics);
      onToast(
        res.splitEntry
          ? '已入库并自动拆分出 1 张独立「地道表达卡」'
          : '已入库并排入艾宾浩斯间隔复习队列'
      );
      const nextPending = res.candidates.find(c => c.status === 'pending');
      if (nextPending) onSelectId(nextPending.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '入库失败');
    } finally {
      setCommitting(false);
    }
  }

  async function handleIgnore() {
    await patchSelected({ status: 'ignored' });
    onToast('已忽略该候选条目');
    const nextPending = candidates.find(c => c.id !== selected.id && c.status === 'pending');
    if (nextPending) onSelectId(nextPending.id);
  }

  async function handleSaveAll() {
    const pending = candidates.filter(c => c.status === 'pending');
    if (pending.length === 0) {
      onToast('队列已全部处理');
      return;
    }
    setSavingAll(true);
    try {
      let latestRes = null;
      for (const c of pending) {
        latestRes = await api.commitCandidate(c.id);
      }
      if (latestRes) {
        onCommitted(latestRes.candidates, latestRes.entries, latestRes.analytics);
        onToast(`已批量入库 ${pending.length} 条至知识库与复习队列`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : '批量入库失败');
    } finally {
      setSavingAll(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left 4 Cols: Dual-Track Queue */}
      <div className="lg:col-span-4 bh-card overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b bh-divider flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-wider bh-muted">QUEUE ({candidates.length})</span>
          <button
            onClick={handleSaveAll}
            disabled={savingAll}
            className="text-xs font-mono underline underline-offset-4 hover:opacity-75 cursor-pointer"
          >
            {savingAll ? '入库中...' : '全部入库'}
          </button>
        </div>

        <div className="divide-y bh-divider max-h-[680px] overflow-y-auto">
          {candidates.map((item, idx) => {
            const isSel = item.id === selected.id;
            const accentCls = item.kind === 'discovery' ? 'bh-accent-primary' : 'bh-accent-error';
            const statusLabel = item.status === 'saved' ? 'SAVED' : item.status === 'ignored' ? 'SKIP' : 'PENDING';
            const statusColor =
              item.status === 'saved'
                ? 'var(--bh-green)'
                : item.status === 'ignored'
                ? 'var(--bh-muted)'
                : 'var(--bh-ochre)';

            return (
              <div
                key={item.id}
                onClick={() => onSelectId(item.id)}
                className={`cursor-pointer p-4 transition ${isSel ? accentCls : ''}`}
                style={{ background: isSel ? 'var(--bh-subtle)' : 'var(--bh-card)' }}
              >
                <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                  <span className="bh-muted">
                    {String(idx + 1).padStart(2, '0')} · {CATEGORIES[item.category]?.code}
                  </span>
                  <span className="font-semibold" style={{ color: statusColor }}>
                    {statusLabel}
                  </span>
                </div>
                <div className="mb-1.5">
                  <KindMarker kind={item.kind} />
                </div>
                <div className="text-xs leading-5">
                  <span className="line-through" style={{ color: 'var(--bh-red)' }}>
                    {item.wrongSnippet}
                  </span>
                  <span className="mx-1 bh-muted">→</span>
                  <span className="font-medium">{item.fixedSnippet}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs font-mono bh-muted">
                  <span>
                    {item.kind === 'discovery'
                      ? 'FROM AI DIALOGUE'
                      : item.originalAlignment === 'divergent'
                      ? 'ORIGINAL: DIVERGENT'
                      : 'ORIGINAL: ALIGNED'}
                  </span>
                  {item.kind === 'error' && (
                    <span style={{ color: 'var(--bh-ochre)' }} className="font-semibold">
                      ×{item.recurrenceCount}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right 8 Cols: Three-Layer Card Editor / Preview */}
      <div className="lg:col-span-8 bh-card p-5 flex flex-col justify-between gap-5">
        <div className="space-y-5">
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bh-divider pb-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <KindMarker kind={selected.kind} />
              <span className="text-xs font-mono bh-muted">
                / {cat.code} {cat.name}
              </span>
              {selected.kind === 'error' && (
                <span className="text-xs font-mono font-semibold" style={{ color: 'var(--bh-ochre)' }}>
                  复发 ×{selected.recurrenceCount}
                </span>
              )}
            </div>
            <button onClick={() => setPreviewBack(v => !v)} className="bh-btn px-3 py-1.5 text-xs font-mono shrink-0">
              {previewBack ? '← 返回编辑' : '预览卡背'}
            </button>
          </div>

          {previewBack ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between text-xs font-mono bh-muted">
                <span>CARD BACK PREVIEW / 极简 5 秒背诵视角</span>
                <span>{cat.code}</span>
              </div>
              <div
                className="border-2 rounded-lg p-6 space-y-4 max-w-xl mx-auto"
                style={{ borderColor: 'var(--bh-ink)', background: 'var(--bh-subtle)' }}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <KindMarker kind={selected.kind} />
                  <span className="bh-muted">
                    {selected.kind === 'error' ? `复发 ×${selected.recurrenceCount}` : 'AI DISCOVERY'}
                  </span>
                </div>
                <div className="space-y-2 border-y bh-divider py-4">
                  <div className="text-sm line-through" style={{ color: 'var(--bh-red)' }}>
                    ✕ {wrongSnippet}
                  </div>
                  <div className="text-base font-semibold" style={{ color: 'var(--bh-green)' }}>
                    ✓ {fixedSnippet}
                  </div>
                </div>
                <p className="text-xs leading-6">
                  <span className="font-mono font-bold mr-2">RULE</span>
                  {ruleSummary}
                </p>
                {selected.kind === 'error' && selected.originalMode === 'collapse' && selected.originalSnippet && (
                  <details className="text-xs bh-muted border-t bh-divider pt-3">
                    <summary className="cursor-pointer font-mono hover:opacity-80">
                      ORIGINAL ALTERNATIVE [+] 原文另辟蹊径（默认折叠）
                    </summary>
                    <div className="mt-2 italic" style={{ color: 'var(--bh-ink)' }}>
                      “{selected.originalSnippet}”
                    </div>
                  </details>
                )}
                {selected.kind === 'error' && selected.originalMode === 'split' && (
                  <div className="text-xs font-mono bh-muted border-t bh-divider pt-3">
                    ORIGINAL ROUTED → 入库时将自动拆分为独立「地道表达卡」
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* LAYER 01 */}
              <section className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-semibold uppercase tracking-wider">LAYER 01 · 核心记忆锚点（复习常显）</span>
                  <span className="bh-muted">5 秒可读可背</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bh-inset p-3.5">
                    <label className="block text-xs font-mono mb-1.5" style={{ color: 'var(--bh-red)' }}>
                      {selected.kind === 'discovery' ? '✕ 常见误用 / 弱表达' : '✕ 最小错误词块'}
                    </label>
                    <input
                      type="text"
                      value={wrongSnippet}
                      onChange={e => setWrongSnippet(e.target.value)}
                      onBlur={handleBlurFields}
                      className="w-full text-xs bg-transparent border-b bh-divider pb-1 focus:outline-none"
                    />
                  </div>
                  <div className="bh-inset p-3.5">
                    <label className="block text-xs font-mono mb-1.5" style={{ color: 'var(--bh-green)' }}>
                      {selected.kind === 'discovery' ? '✓ 精准地道结构' : '✓ 最小修正示范'}
                    </label>
                    <input
                      type="text"
                      value={fixedSnippet}
                      onChange={e => setFixedSnippet(e.target.value)}
                      onBlur={handleBlurFields}
                      className="w-full text-xs bg-transparent border-b bh-divider pb-1 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bh-inset p-3.5">
                  <label className="block text-xs font-mono bh-muted mb-1">RULE TAKEAWAY / 一句话背诵规律</label>
                  <input
                    type="text"
                    value={ruleSummary}
                    onChange={e => setRuleSummary(e.target.value)}
                    onBlur={handleBlurFields}
                    className="w-full text-sm font-medium bg-transparent focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <select
                    value={selected.category}
                    onChange={e => patchSelected({ category: e.target.value as CategoryId })}
                    className="bh-inset px-2.5 py-1 text-xs"
                  >
                    {Object.values(CATEGORIES).map(c => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>

                  {selected.tags.map(t => (
                    <span key={t} className="bh-inset px-2.5 py-1 font-mono flex items-center gap-1.5">
                      #{t}
                      <button
                        onClick={() => patchSelected({ tags: selected.tags.filter(x => x !== t) })}
                        className="bh-muted hover:opacity-70 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}

                  {addingTag ? (
                    <input
                      type="text"
                      autoFocus
                      value={newTagText}
                      onChange={e => setNewTagText(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleAddTag();
                        if (e.key === 'Escape') setAddingTag(false);
                      }}
                      onBlur={handleAddTag}
                      placeholder="输入标签回车"
                      className="bh-inset px-2.5 py-1 text-xs font-mono w-28 focus:outline-none"
                    />
                  ) : (
                    <button
                      onClick={() => setAddingTag(true)}
                      className="bh-btn border-dashed px-2.5 py-1 font-mono bh-muted"
                    >
                      + TAG
                    </button>
                  )}
                </div>
              </section>

              {/* LAYER 02 */}
              <section className="border-t bh-divider pt-3.5">
                <button
                  onClick={() => setShowCtx(v => !v)}
                  className="w-full flex items-center justify-between text-xs font-mono bh-muted hover:opacity-80 cursor-pointer"
                >
                  <span>LAYER 02 · 完整上下文与来源说明（默认折叠）</span>
                  <span>{showCtx ? 'HIDE [-]' : 'SHOW [+]'}</span>
                </button>
                {showCtx && (
                  <div className="mt-3 p-3.5 bh-inset text-xs space-y-1.5 leading-5">
                    <div>
                      <span className="font-mono" style={{ color: 'var(--bh-red)' }}>
                        ORIG:
                      </span>{' '}
                      {selected.userSentence}
                    </div>
                    <div>
                      <span className="font-mono" style={{ color: 'var(--bh-green)' }}>
                        FIX :
                      </span>{' '}
                      {selected.correctedSentence}
                    </div>
                    {selected.explanation && <div className="bh-muted pt-1">{selected.explanation}</div>}
                  </div>
                )}
              </section>

              {/* LAYER 03 */}
              {selected.kind === 'error' && selected.originalSnippet && (
                <section className="border-t bh-divider pt-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className="uppercase tracking-wider bh-muted">LAYER 03 · 原文智能分流</span>
                    <span
                      style={{
                        color: selected.originalAlignment === 'divergent' ? 'var(--bh-ochre)' : 'var(--bh-green)'
                      }}
                    >
                      {selected.originalAlignment === 'divergent' ? '思路不同 · 建议分流防臃肿' : '思路相近 · 已去重合并'}
                    </span>
                  </div>
                  <div className="bh-inset p-3.5 space-y-3 text-xs">
                    <div>
                      <span className="font-mono bh-muted mr-2">TEXT</span>
                      <span className="italic">“{selected.originalSnippet}”</span>
                    </div>
                    {selected.originalAlignment === 'divergent' && (
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: 'collapse', label: '折叠附于卡背（推荐）' },
                            { id: 'split', label: '拆分为独立表达卡' },
                            { id: 'hide', label: '本卡不附原文' }
                          ] as const
                        ).map(opt => (
                          <button
                            key={opt.id}
                            onClick={() => patchSelected({ originalMode: opt.id })}
                            className={`${
                              selected.originalMode === opt.id ? 'bh-btn-solid font-medium' : 'bh-btn bh-muted'
                            } px-3 py-1 text-xs`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Anti-Inference Drills */}
              <section className="border-t bh-divider pt-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="uppercase tracking-wider bh-muted">
                    DRILLS · 关联反推论变体题 ({selected.quizzes.length})
                  </span>
                  <button
                    onClick={handleGenerateVariant}
                    disabled={generatingQuiz}
                    className="underline underline-offset-4 hover:opacity-75 cursor-pointer flex items-center gap-1"
                  >
                    {generatingQuiz && <Loader2 size={11} className="animate-spin" />}
                    {generatingQuiz ? '生成中...' : '+ 生成新语境变体'}
                  </button>
                </div>
                <div className="space-y-2">
                  {selected.quizzes.map((q, idx) => (
                    <label key={q.id} className="flex items-start gap-3 bh-inset p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.enabled !== false}
                        onChange={e => {
                          const nextQuizzes = selected.quizzes.map((item, i) =>
                            i === idx ? { ...item, enabled: e.target.checked } : item
                          );
                          patchSelected({ quizzes: nextQuizzes });
                        }}
                        className="mt-0.5"
                        style={{ accentColor: 'var(--bh-ink)' }}
                      />
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-mono">
                          <span className="font-semibold">{q.typeName}</span>
                          <span className="bh-muted">/ {q.contextNote}</span>
                        </div>
                        <p className="bh-muted whitespace-pre-line leading-5">{q.prompt}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Bottom Commit Action Bar */}
        <div className="border-t bh-divider pt-4 flex items-center justify-between gap-3">
          <button onClick={handleIgnore} className="bh-btn px-3.5 py-2 text-xs font-mono bh-muted">
            忽略此条
          </button>
          <button
            onClick={handleCommit}
            disabled={committing}
            className="bh-btn-solid px-4 py-2 text-xs font-mono font-semibold flex items-center gap-1.5"
          >
            {committing && <Loader2 size={12} className="animate-spin" />}
            {selected.status === 'saved' ? '✓ 更新入库' : '确认并加入复习队列'}
          </button>
        </div>
      </div>
    </div>
  );
}
