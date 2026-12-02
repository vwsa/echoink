import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { CATEGORIES, type Candidate, type ChatMessage, type Passage } from '../types';
import { KindMarker } from './KindMarker';

interface Props {
  passages: Passage[];
  activePassage: Passage;
  candidates: Candidate[];
  chatMessages: ChatMessage[];
  pendingCount: number;
  onSelectPassage: (id: string) => void;
  onPassageUpdated: (p: Passage) => void;
  onGraded: (p: Passage, allCandidates: Candidate[], demoMode: boolean) => void;
  onChatUpdated: (messages: ChatMessage[]) => void;
  onDiscoveryCaptured: (allCandidates: Candidate[], msgId: string) => void;
  onOpenNewPassage: () => void;
  onGotoDistill: (candidateId?: string) => void;
  onToast: (msg: string) => void;
}

const QUICK_PROMPTS = [
  '拓展刚才错题里的「形式宾语 it」高频动词族（make / find / consider...）',
  '辨析 yield / generate / bring 与抽象结果的搭配边界',
  '拆解原文中适合雅思 8.0 写作的高级替换表达'
];

export function StudioView({
  passages,
  activePassage,
  candidates,
  chatMessages,
  pendingCount,
  onSelectPassage,
  onPassageUpdated,
  onGraded,
  onChatUpdated,
  onDiscoveryCaptured,
  onOpenNewPassage,
  onGotoDistill,
  onToast
}: Props) {
  const [revealOriginal, setRevealOriginal] = useState(false);
  const [editingDraft, setEditingDraft] = useState(!activePassage.isGraded);
  const [draft, setDraft] = useState(activePassage.userDraft);
  const [grading, setGrading] = useState(false);
  const [retranslating, setRetranslating] = useState(false);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(
    activePassage.highlights[0]?.candidateId || null
  );
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(activePassage.userDraft);
    setEditingDraft(!activePassage.isGraded);
    setRevealOriginal(false);
    setActiveHighlightId(activePassage.highlights[0]?.candidateId || null);
  }, [activePassage.id]);

  // Debounced auto-save draft to local SQLite
  useEffect(() => {
    if (draft === activePassage.userDraft) return;
    const timer = setTimeout(() => {
      api.updatePassage(activePassage.id, { userDraft: draft }).then(onPassageUpdated).catch(() => {});
    }, 650);
    return () => clearTimeout(timer);
  }, [draft, activePassage.id, activePassage.userDraft]);

  const wordCount = activePassage.englishOriginal.trim().split(/\s+/).filter(Boolean).length;

  const passageErrorCandidates = candidates.filter(
    c => c.passageId === activePassage.id && c.kind === 'error'
  );
  const activeCand =
    passageErrorCandidates.find(c => c.id === activeHighlightId) ||
    passageErrorCandidates[0] ||
    null;

  async function handleRetranslate() {
    setRetranslating(true);
    try {
      const res = await api.translatePassage(activePassage.id);
      onPassageUpdated(res.passage);
      onToast(res.demoMode ? '演示模式已刷新中文提示（配置 API Key 可获真实翻译）' : 'AI 参考中文已更新');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '翻译失败');
    } finally {
      setRetranslating(false);
    }
  }

  async function handleGrade() {
    if (!draft.trim()) {
      onToast('请先在右侧完成你的英文回译');
      return;
    }
    setGrading(true);
    try {
      const res = await api.gradePassage(activePassage.id, draft);
      onGraded(res.passage, res.candidates, res.demoMode);
      setEditingDraft(false);
      setActiveHighlightId(res.passage.highlights[0]?.candidateId || res.newCandidates[0]?.id || null);
      onToast(
        res.demoMode
          ? `演示模式评分完成（识别 ${res.newCandidates.length} 条）`
          : `IELTS 诊断完成，提取 ${res.newCandidates.length} 条错题`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : '评分失败');
    } finally {
      setGrading(false);
    }
  }

  async function handleSendChat(questionText?: string) {
    const q = (questionText ?? chatInput).trim();
    if (!q || chatSending) return;
    setChatSending(true);
    setChatInput('');
    try {
      const res = await api.sendChat(activePassage.id, q);
      onChatUpdated(res.messages);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI 追问失败');
    } finally {
      setChatSending(false);
    }
  }

  async function handleCapture(msg: ChatMessage) {
    if (!msg.discovery || msg.captured) return;
    setCapturingId(msg.id);
    try {
      const res = await api.captureDiscovery(msg.id, activePassage.id, msg.discovery);
      onDiscoveryCaptured(res.candidates, msg.id);
      onToast('已收编关联知识点至「02 条目提炼台」');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '收编失败');
    } finally {
      setCapturingId(null);
    }
  }

  function renderAnnotatedDraft() {
    const text = activePassage.userDraft || draft;
    const spans = activePassage.highlights || [];
    if (!spans.length) {
      return <p className="text-sm leading-7 whitespace-pre-wrap">{text}</p>;
    }

    // Split text sequentially for non-overlapping highlight matches
    type Seg = { text: string; highlight?: { candidateId: string; category: string } };
    let segments: Seg[] = [{ text }];
    for (const h of spans) {
      if (!h.phrase) continue;
      const nextSegments: Seg[] = [];
      let matchedOnce = false;
      for (const seg of segments) {
        if (seg.highlight || matchedOnce) {
          nextSegments.push(seg);
          continue;
        }
        const idx = seg.text.indexOf(h.phrase);
        if (idx === -1) {
          nextSegments.push(seg);
        } else {
          matchedOnce = true;
          if (idx > 0) nextSegments.push({ text: seg.text.slice(0, idx) });
          nextSegments.push({
            text: h.phrase,
            highlight: { candidateId: h.candidateId, category: h.category }
          });
          if (idx + h.phrase.length < seg.text.length) {
            nextSegments.push({ text: seg.text.slice(idx + h.phrase.length) });
          }
        }
      }
      segments = nextSegments;
    }

    return (
      <p className="text-sm leading-7 whitespace-pre-wrap">
        {segments.map((seg, i) =>
          seg.highlight ? (
            <span
              key={i}
              onClick={() => setActiveHighlightId(seg.highlight!.candidateId)}
              className={`bh-hl bh-hl-${seg.highlight.category} ${
                activeHighlightId === seg.highlight.candidateId ? 'active' : ''
              }`}
            >
              {seg.text}
            </span>
          ) : (
            <span key={i}>{seg.text}</span>
          )
        )}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* Status & Source Strip */}
      <div className="bh-card px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="font-semibold">01 选段</span>
          <span className="bh-muted">/</span>
          <span className="font-semibold">02 中译</span>
          <span className="bh-muted">/</span>
          <span
            className={activePassage.isGraded && !editingDraft ? 'font-semibold' : 'font-bold underline underline-offset-4'}
            style={activePassage.isGraded && !editingDraft ? undefined : { color: 'var(--bh-blue)' }}
          >
            03 盲译
          </span>
          <span className="bh-muted">/</span>
          <span
            className={activePassage.isGraded && !editingDraft ? 'font-bold underline underline-offset-4' : 'bh-muted'}
            style={activePassage.isGraded && !editingDraft ? { color: 'var(--bh-blue)' } : undefined}
          >
            04 诊断与 AI 追问
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono bh-muted uppercase">SOURCE</span>
          <select
            value={activePassage.id}
            onChange={e => onSelectPassage(e.target.value)}
            className="bh-inset px-2.5 py-1.5 text-xs focus:outline-none max-w-[260px]"
          >
            {passages.map(p => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <button
            onClick={onOpenNewPassage}
            className="bh-btn px-2.5 py-1.5 text-xs font-mono flex items-center gap-1"
          >
            <Plus size={13} /> 导入新选段
          </button>
        </div>
      </div>

      {/* Split Blind Translation Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: AI Chinese Prompt + Locked Original */}
        <div className="bh-card p-5 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b bh-divider pb-2.5">
              <span className="text-xs font-mono uppercase tracking-wider bh-muted">AI CHINESE PROMPT</span>
              <div className="flex items-center gap-2.5 text-xs font-mono bh-muted">
                <span>
                  {activePassage.level} · {wordCount}W
                </span>
                <button
                  onClick={handleRetranslate}
                  disabled={retranslating}
                  className="bh-btn px-2 py-0.5 text-xs flex items-center gap-1"
                  title="重新生成 AI 参考中文"
                >
                  <RefreshCw size={11} className={retranslating ? 'animate-spin' : ''} /> 重译
                </button>
              </div>
            </div>
            <p className="text-sm leading-7 whitespace-pre-wrap">{activePassage.aiChinese || '（点击右上角“重译”生成参考中文）'}</p>
          </div>

          <div className="border-t bh-divider pt-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider bh-muted">
                ORIGINAL TEXT / {revealOriginal ? 'VISIBLE' : 'LOCKED'}
              </span>
              <button
                onClick={() => setRevealOriginal(v => !v)}
                className="bh-btn px-2.5 py-1 text-xs font-mono"
              >
                {revealOriginal ? '遮蔽原文' : '揭晓原文对照'}
              </button>
            </div>
            <div className="bh-inset p-3.5">
              <p className={`text-xs leading-6 bh-muted ${revealOriginal ? '' : 'bh-blur'}`}>
                {activePassage.englishOriginal}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Back-Translation Editor / Annotated Result */}
        <div className="bh-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b bh-divider pb-2.5">
              <span className="text-xs font-mono uppercase tracking-wider bh-muted">
                {activePassage.isGraded && !editingDraft
                  ? 'ANNOTATED DRAFT / 点击下划线定位'
                  : 'YOUR BACK-TRANSLATION'}
              </span>
              {activePassage.isGraded && (
                <button
                  onClick={() => setEditingDraft(v => !v)}
                  className="text-xs font-mono bh-muted underline underline-offset-4 hover:opacity-80 cursor-pointer"
                >
                  {editingDraft ? '查看诊断标注' : '编辑并重评'}
                </button>
              )}
            </div>

            {activePassage.isGraded && !editingDraft ? (
              <>
                <div className="bh-inset p-4 min-h-[150px]">{renderAnnotatedDraft()}</div>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono bh-muted">
                  <span className="border-b-2 pb-0.5" style={{ borderColor: 'var(--bh-red)' }}>
                    GRA 语法
                  </span>
                  <span className="border-b-2 pb-0.5" style={{ borderColor: 'var(--bh-blue)' }}>
                    LR 搭配
                  </span>
                  <span className="border-b-2 pb-0.5" style={{ borderColor: 'var(--bh-ochre)' }}>
                    STY 地道度
                  </span>
                  <span className="border-b-2 pb-0.5" style={{ borderColor: 'var(--bh-plum)' }}>
                    TR 译意
                  </span>
                </div>
              </>
            ) : (
              <textarea
                rows={7}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                className="w-full text-sm leading-7 bh-inset p-3.5 focus:outline-none"
                placeholder="根据左侧中文尝试盲译为地道英文..."
              />
            )}
          </div>

          <div className="border-t bh-divider pt-3.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono bh-muted">
              {activePassage.isGraded && !editingDraft
                ? `PENDING: ${pendingCount} ITEMS`
                : 'AUTO-SAVED · READY FOR IELTS EVALUATION'}
            </span>
            {activePassage.isGraded && !editingDraft ? (
              <button
                onClick={() => onGotoDistill()}
                className="bh-btn-solid px-4 py-2 text-xs font-semibold tracking-wide"
              >
                前往 02 条目提炼台 ({pendingCount}) →
              </button>
            ) : (
              <button
                onClick={handleGrade}
                disabled={grading}
                className="bh-btn-primary px-4 py-2 text-xs font-semibold tracking-wide flex items-center gap-1.5"
              >
                {grading && <Loader2 size={13} className="animate-spin" />}
                {grading ? 'IELTS 诊断与错题提炼中...' : '提交并按 IELTS 标准诊断'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Post-Grading Dual Panels: IELTS Matrix (5 cols) + AI Discovery Dialogue (7 cols) */}
      {activePassage.isGraded && activePassage.ielts && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 5 Cols: IELTS 4-Dimension Rubric + Active Error Focus */}
          <div className="lg:col-span-5 bh-card p-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-end justify-between border-b bh-divider pb-3">
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider bh-muted">IELTS EVALUATION</div>
                  <h2 className="text-sm font-semibold mt-1">四维诊断矩阵</h2>
                </div>
                <div className="text-right leading-none">
                  <span className="text-xs font-mono bh-muted">BAND </span>
                  <span className="text-3xl font-bold font-mono tabular-nums">
                    {Number(activePassage.ielts.overall || 6.5).toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {[
                  { code: 'TR', name: '译意忠实', data: activePassage.ielts.tr, color: 'var(--bh-plum)' },
                  { code: 'CC', name: '连贯衔接', data: activePassage.ielts.cc, color: 'var(--bh-slate)' },
                  { code: 'LR', name: '词汇搭配', data: activePassage.ielts.lr, color: 'var(--bh-blue)' },
                  { code: 'GRA', name: '语法准确', data: activePassage.ielts.gra, color: 'var(--bh-red)' }
                ].map(d => (
                  <div key={d.code} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold">
                        {d.code} <span className="font-sans font-normal bh-muted">{d.name}</span>
                      </span>
                      <span className="font-mono font-bold tabular-nums">{Number(d.data.score).toFixed(1)}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bh-secondary)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(Number(d.data.score) / 9) * 100}%`, background: d.color }}
                      />
                    </div>
                    <p className="text-xs bh-muted leading-5">{d.data.note}</p>
                  </div>
                ))}
              </div>
            </div>

            {activeCand && (
              <div className="border-t bh-divider pt-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="bh-muted uppercase">ACTIVE ISSUE</span>
                  <span style={{ color: 'var(--bh-ochre)' }} className="font-semibold">
                    复发 ×{activeCand.recurrenceCount}
                  </span>
                </div>
                <div className="p-3.5 bh-inset bh-accent-error space-y-1.5 text-xs">
                  <div className="line-through" style={{ color: 'var(--bh-red)' }}>
                    ✕ {activeCand.wrongSnippet}
                  </div>
                  <div className="font-semibold" style={{ color: 'var(--bh-green)' }}>
                    ✓ {activeCand.fixedSnippet}
                  </div>
                  <p className="bh-muted pt-1 leading-5">{activeCand.ruleSummary}</p>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => onGotoDistill(activeCand.id)}
                    className="text-xs font-mono underline underline-offset-4 hover:opacity-75 cursor-pointer"
                  >
                    进入提炼台精细编辑 →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right 7 Cols: Post-Translation AI Dialogue & Knowledge Discovery Capture */}
          <div className="lg:col-span-7 bh-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bh-divider pb-3">
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider font-semibold" style={{ color: 'var(--bh-blue)' }}>
                    AI DIALOGUE / KNOWLEDGE DISCOVERY
                  </div>
                  <h2 className="text-sm font-semibold mt-1">译后追问探索（挖掘关联盲区，一键收编为卡片）</h2>
                </div>
                <span className="text-xs font-mono bh-muted">已挂载当前选段上下文</span>
              </div>

              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {chatMessages.length === 0 && (
                  <div className="bh-inset p-4 text-xs bh-muted leading-6">
                    向 AI 追问本次回译中遇到的近义词辨析、句型家族或原文地道搭配；每次回答中的核心干货都会自动析出为可一键收编的关联知识点卡片。
                  </div>
                )}

                {chatMessages.map(msg =>
                  msg.role === 'user' ? (
                    <div key={msg.id} className="bh-inset p-3.5 text-xs leading-5">
                      <div className="font-mono bh-muted mb-1">YOU</div>
                      <div className="whitespace-pre-line">{msg.text}</div>
                    </div>
                  ) : (
                    <div
                      key={msg.id}
                      className="border bh-divider rounded-md bh-accent-primary p-3.5 text-xs leading-5 space-y-3"
                      style={{ background: 'var(--bh-card)' }}
                    >
                      <div>
                        <div className="font-mono font-semibold mb-1" style={{ color: 'var(--bh-blue)' }}>
                          AI TUTOR
                        </div>
                        <div className="whitespace-pre-line">{msg.text}</div>
                      </div>
                      {msg.discovery && (
                        <div className="bh-inset p-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1 flex-1 min-w-[200px]">
                            <div className="flex items-center gap-2">
                              <KindMarker kind="discovery" />
                              <span className="font-mono bh-muted">
                                {CATEGORIES[(msg.discovery.category as keyof typeof CATEGORIES) || 'lexis']?.code || 'LR'}
                              </span>
                            </div>
                            <div className="font-medium">{msg.discovery.ruleSummary}</div>
                          </div>
                          <button
                            onClick={() => handleCapture(msg)}
                            disabled={msg.captured || capturingId === msg.id}
                            className={`${
                              msg.captured ? 'bh-btn bh-tint-success' : 'bh-btn-primary'
                            } px-3 py-1.5 text-xs font-mono shrink-0`}
                            style={msg.captured ? { color: 'var(--bh-green)' } : undefined}
                          >
                            {msg.captured
                              ? '✓ 已收编至提炼台'
                              : capturingId === msg.id
                              ? '收编中...'
                              : '+ 收编至提炼台'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                )}
                <div ref={chatEndRef} />
              </div>
            </div>

            <div className="border-t bh-divider pt-3.5 space-y-2.5">
              <div className="text-xs font-mono bh-muted uppercase">SUGGESTED FOLLOW-UPS / 点击即追问</div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map(prompt => (
                  <button
                    key={prompt}
                    disabled={chatSending}
                    onClick={() => handleSendChat(prompt)}
                    className="bh-btn px-2.5 py-1.5 text-xs text-left"
                  >
                    + {prompt}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendChat();
                    }
                  }}
                  placeholder="继续向 AI 追问近义词辨析、句型家族或原文表达..."
                  className="flex-1 text-xs bh-inset px-3 py-2 focus:outline-none"
                />
                <button
                  onClick={() => handleSendChat()}
                  disabled={chatSending || !chatInput.trim()}
                  className="bh-btn-solid px-4 py-2 text-xs font-mono uppercase shrink-0 flex items-center gap-1.5"
                >
                  {chatSending && <Loader2 size={12} className="animate-spin" />}
                  {chatSending ? '思考中' : 'SEND →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
