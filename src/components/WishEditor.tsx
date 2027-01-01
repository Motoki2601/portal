import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { WishDraft } from '../wishEdits';
import { errorsOf, type FieldErrors, type WishFields } from '../wishForm';

interface Props {
  draft: WishDraft;
  onChange: (fields: WishFields) => void;
  onFinish: (save: boolean) => void;
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-bold">{label}</span>
      {children}
      {error && <span role="alert" className="mt-1 block text-sm font-bold text-[#b00020]">{error}</span>}
    </label>
  );
}

/** Fills the screen. Closing it, also with the phone's back gesture, saves. */
export default function WishEditor({ draft, onChange, onFinish }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { fields, seen } = draft;

  // False when something has to be corrected first.
  const close = useCallback(() => {
    const found = errorsOf(fields);
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) { dialog.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus(); return false; }
    onFinish(true);
    return true;
  }, [fields, onFinish]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    // An entry of its own, so that the phone's back gesture closes the form and not the list.
    if (history.state?.wish !== seen.id) history.pushState({ view: 'wishlist', wish: seen.id }, '');
  }, [seen.id]);

  useEffect(() => {
    const onPopState = () => { if (!close()) history.pushState({ view: 'wishlist', wish: seen.id }, ''); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [close, seen.id]);

  const leave = (save: boolean) => {
    if (!save) onFinish(false);
    else if (!close()) return;
    if (history.state?.wish) history.back();
  };
  const text = (name: keyof WishFields) => ({ name, value: fields[name], onChange: (e: { target: { value: string } }) => onChange({ ...fields, [name]: e.target.value }) });

  return (
    <dialog
      ref={dialog} aria-label={`${seen.name}を編集`}
      onCancel={e => { e.preventDefault(); leave(true); }}
      // The browser can close it without asking. What was typed is still here, so it opens again if it cannot be saved.
      onClose={() => { if (!close()) dialog.current?.showModal(); else if (history.state?.wish) history.back(); }}
      className="m-0 mx-auto h-dvh max-h-none w-full max-w-2xl overflow-x-hidden overflow-y-auto bg-paper text-ink"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-2 pt-[env(safe-area-inset-top)] font-bold text-accent">
        <button type="button" onClick={() => leave(true)} className="flex min-h-12 items-center gap-1 px-2"><ChevronLeft size={20} aria-hidden="true" />閉じる</button>
        <button type="button" onClick={() => leave(false)} className="min-h-12 px-2">変更をやめる</button>
      </div>
      <form noValidate onSubmit={e => { e.preventDefault(); leave(true); }} className="space-y-4 px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6">
        <p className="text-sm text-muted">閉じると保存します。</p>
        <Field label="名前" error={errors.name}><input {...text('name')} aria-invalid={!!errors.name} className="field" /></Field>
        <Field label="値段（円）" error={errors.price}><input {...text('price')} aria-invalid={!!errors.price} inputMode="decimal" placeholder="空なら値段未定" className="field" /></Field>
        <fieldset>
          <legend className="mb-1 font-bold">優先度（5が最も高い）</legend>
          <div className="grid grid-cols-5 gap-2">
            {['1', '2', '3', '4', '5'].map(rank => (
              <label key={rank} className="field flex cursor-pointer items-center justify-center px-0 has-checked:border-accent has-checked:bg-accent has-checked:font-bold has-checked:text-white has-focus-visible:outline-4 has-focus-visible:outline-offset-2 has-focus-visible:outline-black">
                <input type="radio" name="rank" value={rank} checked={fields.rank === rank} onChange={text('rank').onChange} className="sr-only" />{rank}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="欲しい理由"><textarea {...text('why')} rows={2} className="field" /></Field>
        <Field label="次にすること"><textarea {...text('next')} rows={2} className="field" /></Field>
        <Field label="商品ページのURL" error={errors.url}><input {...text('url')} aria-invalid={!!errors.url} inputMode="url" autoCapitalize="none" placeholder="https://" className="field" /></Field>
        <Field label="タグ（「、」で区切る）"><input {...text('tags')} className="field" /></Field>
        <Field label="メモ"><textarea {...text('memo')} rows={4} className="field" /></Field>
      </form>
    </dialog>
  );
}
