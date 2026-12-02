import type { EntryKind } from '../types';

export function KindMarker({ kind }: { kind: EntryKind }) {
  if (kind === 'discovery') {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs font-mono font-medium"
        style={{ color: 'var(--bh-blue)' }}
      >
        <span
          className="inline-block w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[7px]"
          style={{ borderBottomColor: 'var(--bh-blue)' }}
        />
        DISCOVERY · 追问延伸
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-mono font-medium"
      style={{ color: 'var(--bh-red)' }}
    >
      <span
        className="inline-block w-2 h-2 rounded-[2px]"
        style={{ background: 'var(--bh-red)' }}
      />
      ERROR · 错题纠偏
    </span>
  );
}
