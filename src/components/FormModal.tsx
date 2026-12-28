import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  submitLabel: string;
  onSubmit: () => Promise<unknown>;
  onClose: () => void;
  children: ReactNode;
}

export default function FormModal({ title, submitLabel, onSubmit, onClose, children }: Props) {
  const titleId = useId();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // 日本語変換の取り消しで押したEscでは閉じない
      if (e.key === 'Escape' && !e.isComposing && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSubmit();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 sm:items-center sm:p-6"
      onClick={e => !saving && e.target === e.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white sm:max-w-lg sm:rounded-3xl"
      >
        <div className="flex items-center justify-between bg-tone py-3 pr-3 pl-6 text-on-tone">
          <h2 id={titleId} className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} disabled={saving} className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-white/20" aria-label="閉じる">
            <X size={20} />
          </button>
        </div>
        <div className="space-y-5 overflow-y-auto px-6 py-5">{children}</div>
        <div className="flex gap-3 border-t border-line px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-quiet flex-1">キャンセル</button>
          <button type="submit" disabled={saving} className="btn btn-tone flex-1">{saving ? '保存中…' : submitLabel}</button>
        </div>
      </form>
    </div>
  );
}
