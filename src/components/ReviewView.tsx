import { useEffect, useState } from 'react';
import { api } from '../api';
import { CATEGORIES, type AnalyticsData, type Rating, type VaultEntry } from '../types';
import { KindMarker } from './KindMarker';

interface Props {
  entries: VaultEntry[];
  queueIds: string[];
  filterLabel: string | null;
  onClearFilter: () => void;
  onReviewed: (entries: VaultEntry[], analytics: AnalyticsData) => void;
  onGotoVault: () => void;
  onToast: (msg: string) => void;
}

export function ReviewView({
  entries,
  queueIds,
  filterLabel,
  onClearFilter,
  onReviewed,
  onGotoVault,
  onToast
}: Props) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [feedback, setFeedback] = useState<{ correct: boolean; message: string } | null>(null);
  const [selectedChunk, setSelectedChunk] = useState<number | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [inputText, setInputText] = useState('');
  const [showOriginal, setShowOriginal] = useState(false);
  const [submittingRate, setSubmittingRate] = useState(false);

  // Reset queue cursor when filter or queue changes explicitly
  useEffect(() => {
    setIndex(0);
    resetCard();
  }, [filterLabel, queueIds.join(',')]);

  function resetCard() {
    setFlipped(false);
    setAnswered(false);
    setFeedback(null);
    setSelectedChunk(null);
    setSelectedOption(null);
    setInputText('');
    setShowOriginal(false);
  }

  const currentId = queueIds[index];
  const item = entries.find(e => e.id === currentId) || null;
  const total = queueIds.length;

  async function handleRate(rating: Rating) {
    if (!item || submittingRate) return;
    setSubmittingRate(true);
    try {
      const res = await api.reviewEntry(item.id, rating, item.nextQuiz?.id);
      onReviewed(res.entries, res.analytics);
      const labelMap: Record<Rating, string> = {
        again: 'AGAIN / 10 分钟后重练',
        hard: `HARD / ${res.entry.intervalDays} 天后复习`,
        good: `GOOD / ${res.entry.intervalDays} 天后复习`,
        easy: `EASY / ${res.entry.intervalDays} 天后复习`
      };
      onToast(labelMap[rating]);
      setIndex(prev => prev + 1);
      resetCard();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '提交评分失败');
    } finally {
      setSubmittingRate(false);
    }
  }

  // Keyboard shortcuts 1–4 when flipped
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!flipped || !item) return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const map: Record<string, Rating> = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };
      if (map[e.key]) {
        e.preventDefault();
        handleRate(map[e.key]);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipped, item?.id, submittingRate]);

  if (total === 0 || index >= total || !item) {
    return (
      <div className="bh-card p-10 max-w-xl mx-auto text-center space-y-4">
        <div
          className="w-11 h-11 rounded-full border-2 mx-auto flex items-center justify-center font-mono font-bold text-base"
          style={{ borderColor: 'var(--bh-green)', color: 'var(--bh-green)' }}
        >
          ✓
        </div>
        <h2 className="text-base font-semibold tracking-wide">
          {total === 0 ? '今日暂无到期复习卡片' : '本轮间隔复习已完成'}
        </h2>
        <p className="text-xs bh-muted leading-5">
          {total === 0
            ? '所有条目均在安全记忆间隔内；你也可以在「04 知识库与统计」中挑选薄弱标签发起专项突击。'
            : `已完成 ${total} 张反推论主动提取卡片，FSRS 调度引擎已持久化更新下次复习间隔。`}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          {total > 0 && (
            <button
              onClick={() => {
                setIndex(0);
                resetCard();
              }}
              className="bh-btn px-4 py-2 text-xs font-mono"
            >
              再练一轮
            </button>
          )}
          <button onClick={onGotoVault} className="bh-btn-solid px-4 py-2 text-xs font-mono">
            前往 04 知识库与统计 →
          </button>
        </div>
      </div>
    );
  }

  const quiz = item.nextQuiz;
  const progressPct = Math.round((index / total) * 100);
  const stageText = `REV ${String(item.reps + 1).padStart(2, '0')} · INT ${Math.max(1, Math.round(item.intervalDays))}D`;

  function handleSelectChunk(idx: number) {
    setSelectedChunk(idx);
    setAnswered(true);
    setFlipped(true);
    const ok = idx === quiz.errorIndex;
    setFeedback({
      correct: ok,
      message: ok
        ? `精准排雷：${quiz.answerFix}`
        : `实际病灶在「${quiz.chunks?.[quiz.errorIndex ?? 0] || ''}」→ ${quiz.answerFix}`
    });
  }

  function handleNoError() {
    setAnswered(true);
    setFlipped(true);
    setFeedback({
      correct: false,
      message: `本句藏有隐蔽错误：「${quiz.chunks?.[quiz.errorIndex ?? 0] || ''}」→ ${quiz.answerFix}`
    });
  }

  function handleSubmitMicro() {
    const val = inputText.trim();
    setAnswered(true);
    setFlipped(true);
    const kws = quiz.expectedKeywords || [];
    const hasKw = kws.length === 0 ? val.length > 0 : kws.some(k => val.toLowerCase().includes(k.toLowerCase()));
    let hitForbidden = false;
    if (quiz.forbiddenPattern) {
      try {
        hitForbidden = new RegExp(quiz.forbiddenPattern, 'i').test(val);
      } catch {
        hitForbidden = false;
      }
    }
    const ok = val.length > 0 && hasKw && !hitForbidden;
    setFeedback({
      correct: ok,
      message: `参考表达：${quiz.modelAnswer || item?.fixedSnippet}`
    });
  }

  function handleSelectOption(idx: number) {
    setSelectedOption(idx);
    setAnswered(true);
    setFlipped(true);
    const ok = idx === quiz.correctOption;
    setFeedback({
      correct: ok,
      message: ok ? '语域与搭配判断精准。' : `最佳项为 ${String.fromCharCode(65 + (quiz.correctOption ?? 0))}。`
    });
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Progress Ledger */}
      <div className="bh-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-3">
            <span className="font-semibold">
              {filterLabel ? `FOCUS DRILL / ${filterLabel}` : 'EBBINGHAUS QUEUE / 今日到期'}
            </span>
            {filterLabel && (
              <button onClick={onClearFilter} className="underline underline-offset-4 bh-muted cursor-pointer">
                切回全部到期
              </button>
            )}
          </div>
          <div className="flex items-center gap-4 bh-muted">
            <span>{stageText}</span>
            <span className="font-bold" style={{ color: 'var(--bh-ink)' }}>
              {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
          </div>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bh-secondary)' }}>
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{ width: `${progressPct}%`, background: 'var(--bh-ink)' }}
          />
        </div>
      </div>

      {/* Active Recall Card */}
      <div className="bh-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bh-divider pb-3 text-xs font-mono">
          <div className="flex items-center gap-2.5">
            <span
              className="px-2.5 py-0.5 rounded-[4px] font-semibold"
              style={{ background: 'var(--bh-ink)', color: 'var(--bh-card)' }}
            >
              {quiz.typeName}
            </span>
            <span className="bh-muted">{quiz.contextNote}</span>
          </div>
          <span className="bh-muted">
            {flipped ? `${CATEGORIES[item.category].code} · ${CATEGORIES[item.category].name}` : 'TAGS HIDDEN / 防推论'}
          </span>
        </div>

        <div className="space-y-4">
          <p className="text-sm font-medium leading-7 whitespace-pre-line">{quiz.prompt}</p>

          {quiz.type === 'blind_spot' && quiz.chunks && (
            <>
              <div className="p-4 bh-inset flex flex-wrap gap-2">
                {quiz.chunks.map((chunk, idx) => {
                  let cls = 'bh-btn';
                  if (answered) {
                    if (idx === quiz.errorIndex) cls = 'border rounded-md bh-tint-success font-semibold';
                    else if (idx === selectedChunk && idx !== quiz.errorIndex) cls = 'border rounded-md bh-tint-error';
                    else cls = 'border bh-divider rounded-md opacity-65';
                  }
                  return (
                    <button
                      key={idx}
                      disabled={answered}
                      onClick={() => handleSelectChunk(idx)}
                      className={`px-3 py-1.5 text-sm transition ${cls}`}
                    >
                      {chunk}
                    </button>
                  );
                })}
              </div>
              {!answered && (
                <div className="flex items-center justify-between text-xs">
                  <button onClick={handleNoError} className="bh-btn px-3 py-1.5 font-mono bh-muted">
                    NO ERROR · 本句无错
                  </button>
                  <span className="font-mono bh-muted">点击疑似错误词块提交</span>
                </div>
              )}
            </>
          )}

          {quiz.type === 'micro_translate' && (
            <div className="space-y-3">
              <input
                type="text"
                disabled={answered}
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !answered) handleSubmitMicro();
                }}
                placeholder="直接输入英文短语（无字母提示）..."
                className="w-full text-sm bh-inset px-3.5 py-2.5 focus:outline-none"
              />
              {!answered && (
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => {
                      setAnswered(true);
                      setFlipped(true);
                      setFeedback({ correct: false, message: `参考表达：${quiz.modelAnswer || item.fixedSnippet}` });
                    }}
                    className="text-xs font-mono bh-muted underline underline-offset-4 cursor-pointer"
                  >
                    直接翻面背诵
                  </button>
                  <button onClick={handleSubmitMicro} className="bh-btn-solid px-4 py-2 text-xs font-mono">
                    SUBMIT 校验
                  </button>
                </div>
              )}
            </div>
          )}

          {quiz.type === 'nuance_contrast' && quiz.options && (
            <div className="space-y-2">
              {quiz.options.map((opt, idx) => {
                let cls = 'bh-btn';
                if (answered) {
                  if (idx === quiz.correctOption) cls = 'border rounded-md bh-tint-success font-medium';
                  else if (idx === selectedOption && idx !== quiz.correctOption) cls = 'border rounded-md bh-tint-error';
                  else cls = 'border bh-divider rounded-md opacity-65';
                }
                return (
                  <button
                    key={idx}
                    disabled={answered}
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full text-left p-3.5 text-sm transition flex items-start gap-3 ${cls}`}
                  >
                    <span className="font-mono text-xs font-bold mt-0.5">{String.fromCharCode(65 + idx)}.</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {quiz.type === 'rule_recall' && !flipped && (
            <div className="p-5 bh-inset border-dashed text-center space-y-3">
              <p className="text-xs bh-muted">先在脑中完整复述规律或改写结果，再翻面核对。</p>
              <button
                onClick={() => {
                  setAnswered(true);
                  setFlipped(true);
                  setFeedback({ correct: true, message: quiz.modelAnswer || item.ruleSummary });
                }}
                className="bh-btn-solid px-5 py-2 text-xs font-mono"
              >
                REVEAL · 翻面核对
              </button>
            </div>
          )}

          {feedback && (
            <div className={`p-3.5 border rounded-md text-xs leading-5 ${feedback.correct ? 'bh-tint-success' : 'bh-tint-error'}`}>
              <span
                className="font-mono font-bold mr-2"
                style={{ color: feedback.correct ? 'var(--bh-green)' : 'var(--bh-red)' }}
              >
                {feedback.correct ? '[PASS]' : '[MISS]'}
              </span>
              {feedback.message}
            </div>
          )}
        </div>

        {/* Flipped Back */}
        {flipped && (
          <div className="border-t bh-divider pt-5 space-y-4 bh-fade">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <KindMarker kind={item.kind} />
              <div className="flex flex-wrap items-center gap-2">
                {item.tags.map(t => (
                  <span key={t} className="bh-inset px-2 py-0.5">
                    #{t}
                  </span>
                ))}
                {item.kind === 'error' && (
                  <span className="font-semibold" style={{ color: 'var(--bh-ochre)' }}>
                    复发 ×{item.recurrenceCount}
                  </span>
                )}
              </div>
            </div>

            <div className={`bh-inset p-4 space-y-2.5 ${item.kind === 'discovery' ? 'bh-accent-primary' : 'bh-accent-error'}`}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
                <span className="line-through" style={{ color: 'var(--bh-red)' }}>
                  ✕ {item.wrongSnippet}
                </span>
                <span className="hidden sm:inline bh-muted">→</span>
                <span className="font-semibold" style={{ color: 'var(--bh-green)' }}>
                  ✓ {item.fixedSnippet}
                </span>
              </div>
              <p className="text-xs leading-6 pt-2 border-t bh-divider">
                <span className="font-mono font-bold mr-2">RULE</span>
                {item.ruleSummary}
              </p>
            </div>

            <div>
              <button
                onClick={() => setShowOriginal(v => !v)}
                className="text-xs font-mono bh-muted hover:opacity-80 cursor-pointer"
              >
                {showOriginal ? '[-] 收起原句与经典原文' : '[+] 展开当年原句与经典原文'}
              </button>
              {showOriginal && (
                <div className="mt-2.5 p-3.5 bh-inset text-xs space-y-1.5 leading-5">
                  <div className="font-mono bh-muted">SOURCE: {item.source}</div>
                  {item.userSentence && (
                    <div>
                      <span className="font-mono" style={{ color: 'var(--bh-red)' }}>
                        ORIG:
                      </span>{' '}
                      {item.userSentence}
                    </div>
                  )}
                  {item.correctedSentence && (
                    <div>
                      <span className="font-mono" style={{ color: 'var(--bh-green)' }}>
                        FIX :
                      </span>{' '}
                      {item.correctedSentence}
                    </div>
                  )}
                  {item.originalSnippet && item.originalMode !== 'hide' && (
                    <div className="pt-1.5 border-t bh-divider italic">“{item.originalSnippet}”</div>
                  )}
                </div>
              )}
            </div>

            {/* 4-Button FSRS Rating Bar */}
            <div className="space-y-2 pt-2">
              <div className="text-xs font-mono bh-muted text-center">RATE RECALL (KEYS 1–4)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    { r: 'again', title: '1 · 忘了', color: 'var(--bh-red)', next: item.schedulePreview.again.label },
                    { r: 'hard', title: '2 · 吃力', color: 'var(--bh-ochre)', next: item.schedulePreview.hard.label },
                    { r: 'good', title: '3 · 记得', color: 'var(--bh-blue)', next: item.schedulePreview.good.label },
                    { r: 'easy', title: '4 · 秒答', color: 'var(--bh-green)', next: item.schedulePreview.easy.label }
                  ] as const
                ).map(btn => (
                  <button
                    key={btn.r}
                    disabled={submittingRate}
                    onClick={() => handleRate(btn.r)}
                    className="bh-btn p-3 text-center"
                    style={{ borderTop: `3px solid ${btn.color}` }}
                  >
                    <div className="text-xs font-mono font-bold" style={{ color: btn.color }}>
                      {btn.title}
                    </div>
                    <div className="text-xs font-mono bh-muted mt-0.5">{btn.next}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
