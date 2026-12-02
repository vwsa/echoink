import { useRef, useState } from 'react';
import { X, Check, Download, Upload, Loader2 } from 'lucide-react';
import { api } from '../api';
import type { AppSettings } from '../types';

interface Props {
  settings: AppSettings;
  onClose: () => void;
  onSaved: (s: AppSettings) => void;
  onImported: () => Promise<void>;
  onToast: (msg: string) => void;
}

const OPENAI_PRESETS = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { label: 'Ollama (本地)', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:14b' }
];

export function SettingsModal({ settings, onClose, onSaved, onImported, onToast }: Props) {
  const [provider, setProvider] = useState<'openai' | 'gemini'>(settings.provider);
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(settings.openaiBaseUrl);
  const [openaiModel, setOpenaiModel] = useState(settings.openaiModel);
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await api.saveSettings({
        provider,
        openaiBaseUrl: openaiBaseUrl.trim(),
        openaiModel: openaiModel.trim(),
        ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
        geminiModel: geminiModel.trim(),
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {})
      });
      onSaved(updated);
      onToast(updated.liveMode ? '模型配置已保存（实时 AI 模式已启用）' : '配置已保存（当前为本地演示模式）');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testSettings({
        provider,
        openaiBaseUrl: openaiBaseUrl.trim(),
        openaiModel: openaiModel.trim(),
        ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
        geminiModel: geminiModel.trim(),
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {})
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof Error ? err.message : '测试失败' });
    } finally {
      setTesting(false);
    }
  }

  async function handleExport() {
    try {
      const data = await api.exportAll();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `echoink-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('已导出本地 SQLite 全部学习数据备份');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '导出失败');
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await api.importAll(json);
      await onImported();
      onToast('备份数据已成功恢复');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '导入失败：请检查 JSON 格式');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(20, 24, 22, 0.42)' }}>
      <div className="bh-card w-full max-w-lg overflow-hidden bh-fade">
        <div className="px-5 py-3.5 border-b bh-divider flex items-center justify-between">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider bh-muted">SETTINGS / MODEL & BACKUP</div>
            <h2 className="text-sm font-semibold mt-0.5">模型接口配置与本地数据备份</h2>
          </div>
          <button onClick={onClose} className="bh-btn w-8 h-8 flex items-center justify-center" aria-label="关闭">
            <X size={15} />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Provider Switch */}
          <div className="space-y-2">
            <label className="text-xs font-mono uppercase bh-muted block">AI 协议选择</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setProvider('openai')}
                className={`p-3 text-left text-xs border rounded-md transition ${provider === 'openai' ? 'bh-tint-primary font-semibold' : 'bh-btn bh-muted'}`}
              >
                <div className="font-mono">OPENAI COMPATIBLE</div>
                <div className="mt-0.5 font-normal bh-muted">OpenAI / DeepSeek / OpenRouter / Ollama</div>
              </button>
              <button
                onClick={() => setProvider('gemini')}
                className={`p-3 text-left text-xs border rounded-md transition ${provider === 'gemini' ? 'bh-tint-primary font-semibold' : 'bh-btn bh-muted'}`}
              >
                <div className="font-mono">GOOGLE GEMINI</div>
                <div className="mt-0.5 font-normal bh-muted">Gemini 2.5 Flash / Pro 原生接口</div>
              </button>
            </div>
          </div>

          {provider === 'openai' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {OPENAI_PRESETS.map(p => (
                  <button
                    key={p.label}
                    onClick={() => {
                      setOpenaiBaseUrl(p.baseUrl);
                      setOpenaiModel(p.model);
                    }}
                    className="bh-btn px-2.5 py-1 text-xs font-mono"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-mono bh-muted">BASE URL</label>
                <input
                  type="text"
                  value={openaiBaseUrl}
                  onChange={e => setOpenaiBaseUrl(e.target.value)}
                  className="w-full bh-inset px-3 py-2 text-xs font-mono focus:outline-none"
                  placeholder="https://api.openai.com/v1"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-mono bh-muted">MODEL NAME</label>
                <input
                  type="text"
                  value={openaiModel}
                  onChange={e => setOpenaiModel(e.target.value)}
                  className="w-full bh-inset px-3 py-2 text-xs font-mono focus:outline-none"
                  placeholder="gpt-4o-mini / deepseek-chat"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono bh-muted">API KEY（仅保存在本机 SQLite）</label>
                  {settings.openaiHasKey && (
                    <span className="text-xs font-mono" style={{ color: 'var(--bh-green)' }}>
                      已配置 {settings.openaiKeyMasked}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={openaiApiKey}
                  onChange={e => setOpenaiApiKey(e.target.value)}
                  className="w-full bh-inset px-3 py-2 text-xs font-mono focus:outline-none"
                  placeholder={settings.openaiHasKey ? '留空保持已保存的 Key，或输入新 Key 覆盖' : 'sk-...（本地 Ollama 可留空）'}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-mono bh-muted">GEMINI MODEL</label>
                <input
                  type="text"
                  value={geminiModel}
                  onChange={e => setGeminiModel(e.target.value)}
                  className="w-full bh-inset px-3 py-2 text-xs font-mono focus:outline-none"
                  placeholder="gemini-2.5-flash"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono bh-muted">GEMINI API KEY（仅保存在本机 SQLite）</label>
                  {settings.geminiHasKey && (
                    <span className="text-xs font-mono" style={{ color: 'var(--bh-green)' }}>
                      已配置 {settings.geminiKeyMasked}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={e => setGeminiApiKey(e.target.value)}
                  className="w-full bh-inset px-3 py-2 text-xs font-mono focus:outline-none"
                  placeholder={settings.geminiHasKey ? '留空保持已保存的 Key，或输入新 Key 覆盖' : 'AIza...'}
                />
              </div>
            </div>
          )}

          {testResult && (
            <div
              className={`p-3 border rounded-md text-xs font-mono ${testResult.ok ? 'bh-tint-success' : 'bh-tint-error'}`}
              style={{ color: testResult.ok ? 'var(--bh-green)' : 'var(--bh-red)' }}
            >
              {testResult.message}
            </div>
          )}

          {/* Local Backup Section */}
          <div className="border-t bh-divider pt-4 space-y-2.5">
            <div className="text-xs font-mono uppercase bh-muted">DATA BACKUP / 本地数据库备份</div>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleExport} className="bh-btn px-3 py-1.5 text-xs font-mono flex items-center gap-1.5">
                <Download size={13} /> 导出 JSON 备份
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="bh-btn px-3 py-1.5 text-xs font-mono flex items-center gap-1.5"
              >
                <Upload size={13} /> 导入 JSON 恢复
              </button>
              <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t bh-divider flex items-center justify-between gap-2">
          <button onClick={handleTest} disabled={testing} className="bh-btn px-3.5 py-2 text-xs font-mono flex items-center gap-1.5">
            {testing && <Loader2 size={13} className="animate-spin" />} 测试连接
          </button>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="bh-btn px-3.5 py-2 text-xs font-mono bh-muted">取消</button>
            <button onClick={handleSave} disabled={saving} className="bh-btn-solid px-4 py-2 text-xs font-mono font-semibold flex items-center gap-1.5">
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} 保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
