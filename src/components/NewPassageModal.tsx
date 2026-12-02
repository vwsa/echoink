import { useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { api } from '../api';
import type { Passage } from '../types';

interface Props {
  onClose: () => void;
  onCreated: (passage: Passage, demoMode: boolean) => void;
  onToast: (msg: string) => void;
}

export function NewPassageModal({ onClose, onCreated, onToast }: Props) {
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('IELTS 8.0+');
  const [englishOriginal, setEnglishOriginal] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!englishOriginal.trim()) {
      onToast('请粘贴英文原文片段');
      return;
    }
    setLoading(true);
    try {
      const res = await api.createPassage({
        title: title.trim() || `经典选段 · ${new Date().toLocaleDateString('zh-CN')}`,
        level,
        englishOriginal: englishOriginal.trim(),
        autoTranslate: true
      });
      onCreated(res.passage, res.demoMode);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '创建失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(20, 24, 22, 0.42)' }}>
      <div className="bh-card w-full max-w-xl overflow-hidden bh-fade">
        <div className="px-5 py-3.5 border-b bh-divider flex items-center justify-between">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider bh-muted">STEP 01–02 / NEW PASSAGE</div>
            <h2 className="text-sm font-semibold mt-0.5">导入经典英文选段并自动生成参考中文</h2>
          </div>
          <button onClick={onClose} className="bh-btn w-8 h-8 flex items-center justify-center" aria-label="关闭">
            <X size={15} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-mono bh-muted">出处标题</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="例如：The Economist / AI & Productivity"
                className="w-full bh-inset px-3 py-2 text-xs focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-mono bh-muted">语料难度</label>
              <select
                value={level}
                onChange={e => setLevel(e.target.value)}
                className="w-full bh-inset px-3 py-2 text-xs focus:outline-none"
              >
                <option value="IELTS 7.5+">IELTS 7.5+</option>
                <option value="IELTS 8.0+">IELTS 8.0+</option>
                <option value="CLASSIC ESSAY">CLASSIC ESSAY</option>
                <option value="ACADEMIC">ACADEMIC</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-mono bh-muted">经典英文原文（创建后将自动折叠锁止，防剧透）</label>
            <textarea
              rows={7}
              value={englishOriginal}
              onChange={e => setEnglishOriginal(e.target.value)}
              placeholder="在此粘贴 50–150 词的英文经典段落..."
              className="w-full bh-inset p-3.5 text-sm leading-6 focus:outline-none"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t bh-divider flex items-center justify-end gap-2">
          <button onClick={onClose} className="bh-btn px-3.5 py-2 text-xs font-mono bh-muted">取消</button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="bh-btn-primary px-4 py-2 text-xs font-mono font-semibold flex items-center gap-1.5"
          >
            {loading && <Loader2 size={13} className="animate-spin" />}
            {loading ? 'AI 中译生成中...' : '保存并生成 AI 参考中文 →'}
          </button>
        </div>
      </div>
    </div>
  );
}
