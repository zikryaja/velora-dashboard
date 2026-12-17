import { useState } from 'react';

type FieldPair = { source: string; target: string; optional?: boolean };

export function TranslateFormFields({ english, disabled, className, fields }: {
  english: boolean; disabled: boolean; className: string; fields: FieldPair[];
}) {
  const t = (id: string, en: string) => english ? en : id;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function translate(form: HTMLFormElement | null) {
    if (!form || pending || disabled) return;
    setMessage('');
    setFailed(false);
    const pairs = [];
    for (const field of fields) {
      const source = form.elements.namedItem(field.source);
      const target = form.elements.namedItem(field.target);
      if (!(source instanceof HTMLInputElement || source instanceof HTMLTextAreaElement) ||
          !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      const value = source.value.trim();
      if (!value && field.optional) continue;
      if (!value) {
        setFailed(true);
        setMessage(t('Isi teks Indonesia terlebih dahulu.', 'Enter the Indonesian text first.'));
        source.focus();
        return;
      }
      pairs.push({ source, target, value, previous: target.value });
    }
    if (!pairs.length) return;
    setPending(true);
    try {
      const response = await fetch('/api/v1/room-types/translate-texts', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pairs.map(pair => pair.value)),
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (!Array.isArray(data) || data.length !== pairs.length ||
          data.some(value => typeof value !== 'string' || !value.trim())) throw new Error();
      if (!form.isConnected) return;
      if (pairs.some(pair => pair.source.value.trim() !== pair.value || pair.target.value !== pair.previous)) {
        setMessage(t('Isian berubah. Klik terjemahkan lagi untuk memakai teks terbaru.', 'Fields changed. Translate again to use the latest text.'));
        return;
      }
      if (pairs.some(({ target }, index) => target.maxLength >= 0 && data[index].trim().length > target.maxLength)) {
        setFailed(true);
        setMessage(t('Terjemahan melebihi batas karakter. Ringkas teks Indonesia atau isi versi Inggris secara manual.', 'The translation exceeds the character limit. Shorten the Indonesian text or enter English manually.'));
        return;
      }
      pairs.forEach(({ target }, index) => { target.value = data[index].trim(); });
      setMessage(t('Terjemahan siap. Periksa dan edit bila perlu.', 'Translation ready. Review and edit if needed.'));
      pairs[0].target.focus();
    } catch {
      setFailed(true);
      setMessage(t('Terjemahan gagal. Coba lagi atau isi versi Inggris secara manual.', 'Translation failed. Retry or enter the English text manually.'));
    } finally {
      setPending(false);
    }
  }

  return <div className={className}>
    <button type="button" disabled={disabled || pending} className="min-h-11 rounded-lg bg-velora-gold px-3 text-[#151515] disabled:opacity-50"
      onClick={event => void translate(event.currentTarget.form)}>
      {pending ? t('Menerjemahkan…', 'Translating…') : t('Terjemahkan otomatis', 'Translate automatically')}
    </button>
    {message && <p className="mt-1 text-sm" role={failed ? 'alert' : 'status'}>{message}</p>}
  </div>;
}
