import { useEffect, useState, type FormEvent } from 'react';

type Facility = {
  id: string; nameId: string; nameEn: string; descriptionId: string; descriptionEn: string;
  position: number; mediaId: string | null; active: boolean; published: boolean;
};
const field = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

export function Facilities({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [rows, setRows] = useState<Facility[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState<Facility | 'new' | null>(null);
  const [confirming, setConfirming] = useState<Facility | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setBusy] = useState(false);
  const [translating, setTranslating] = useState(false);
  const busy = saving || translating;
  const [englishOpen, setEnglishOpen] = useState(false);
  const [translation, setTranslation] = useState({ nameEn: '', descriptionEn: '' });
  const [translationError, setTranslationError] = useState('');
  const [translationStatus, setTranslationStatus] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    void fetch(`/api/v1/facilities?page=${page}&limit=25`, { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) { setRows(result.data); setPages(Math.max(1, result.meta.totalPages)); }
      })
      .catch(() => { if (!controller.signal.aborted) setError(t('Daftar fasilitas gagal dimuat.', 'Could not load facilities.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, reload, english]);

  function editFacility(facility: Facility | 'new') {
    setEditing(facility);
    setConfirming(null);
    setError('');
    setEnglishOpen(false);
    setTranslationError('');
    setTranslationStatus('');
    setTranslation(facility === 'new'
      ? { nameEn: '', descriptionEn: '' }
      : { nameEn: facility.nameEn, descriptionEn: facility.descriptionEn });
  }

  async function translate(form: HTMLFormElement | null) {
    if (!form || busy) return;
    const fields = new FormData(form);
    const nameId = String(fields.get('nameId') ?? '').trim();
    const descriptionId = String(fields.get('descriptionId') ?? '').trim();
    if (!nameId || !descriptionId) {
      setTranslationError(t('Isi nama dan deskripsi Indonesia terlebih dahulu.', 'Enter the Indonesian name and description first.'));
      return;
    }
    setTranslating(true);
    setTranslationError('');
    setTranslationStatus('');
    try {
      const response = await fetch('/api/v1/room-types/translate', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nameId, descriptionId }),
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (typeof data?.nameEn !== 'string' || typeof data.descriptionEn !== 'string') throw new Error();
      setTranslation({ nameEn: data.nameEn, descriptionEn: data.descriptionEn });
      setTranslationStatus(t('Terjemahan siap ditinjau.', 'Translation ready to review.'));
    } catch {
      setTranslationError(t('Terjemahan gagal. Coba lagi atau isi versi Inggris secara manual.', 'Translation failed. Retry or enter the English text manually.'));
    } finally {
      setEnglishOpen(true);
      setTranslating(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || !editing) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const nameEn = translation.nameEn.trim();
    const descriptionEn = translation.descriptionEn.trim();
    if (!nameEn || !descriptionEn || nameEn.length > 120 || descriptionEn.length > 4000) {
      setEnglishOpen(true);
      setTranslationError(t('Isi nama Inggris (maks. 120 karakter) dan deskripsi Inggris (maks. 4.000 karakter).', 'Enter an English name (max 120 characters) and description (max 4,000 characters).'));
      return;
    }
    const file = fields.get('image');
    if (file instanceof File && file.size > 5 * 1024 * 1024) { setError(t('Ukuran gambar maksimum 5 MB.', 'Image size must be at most 5 MB.')); return; }
    const oldMediaId = editing === 'new' ? null : editing.mediaId;
    setBusy(true); setError(''); setNotice('');
    let uploadedId = '';
    try {
      let mediaId = fields.has('removeImage') ? null : oldMediaId;
      if (file instanceof File && file.size > 0) {
        const upload = new FormData(); upload.append('file', file);
        const response = await fetch('/api/v1/media', { method: 'POST', credentials: 'same-origin', body: upload });
        if (!response.ok) throw new Error('upload');
        const result = await response.json();
        uploadedId = result.data.id; mediaId = uploadedId;
      }
      const body = {
        nameId: String(fields.get('nameId') ?? '').trim(), nameEn,
        descriptionId: String(fields.get('descriptionId') ?? '').trim(), descriptionEn,
        position: Number(fields.get('position')), published: fields.has('published'), mediaId,
      };
      const isNew = editing === 'new';
      const response = await fetch(`/api/v1/facilities${isNew ? '' : '/' + encodeURIComponent(editing.id)}`, {
        method: isNew ? 'POST' : 'PATCH', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(response.status === 409 ? 'conflict' : 'save');
      if (oldMediaId && oldMediaId !== mediaId) {
        await fetch(`/api/v1/media/${encodeURIComponent(oldMediaId)}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
      }
      setEditing(null);
      setNotice(isNew ? t('Fasilitas berhasil ditambahkan.', 'Facility added.') : t('Fasilitas berhasil diperbarui.', 'Facility updated.'));
      setReload(value => value + 1);
    } catch (reason) {
      if (uploadedId) await fetch(`/api/v1/media/${encodeURIComponent(uploadedId)}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
      setError(reason instanceof Error && reason.message === 'conflict'
        ? t('Fasilitas sedang berubah. Muat ulang sebelum mencoba lagi.', 'Facility changed concurrently. Reload before retrying.')
        : t('Fasilitas atau gambar gagal disimpan.', 'Could not save the facility or image.'));
    } finally { setBusy(false); }
  }

  async function deactivate() {
    if (!confirming || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/v1/facilities/${encodeURIComponent(confirming.id)}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!response.ok) throw new Error();
      setConfirming(null); setNotice(t('Fasilitas dinonaktifkan. Riwayat tetap tersimpan.', 'Facility deactivated. Its history is retained.'));
      setReload(value => value + 1);
    } catch { setError(t('Fasilitas belum dapat dinonaktifkan.', 'Could not deactivate the facility.')); }
    finally { setBusy(false); }
  }

  return <section className="staff-page staff-page-facilities">
    <div className="staff-page-toolbar"><p>{t('Susun dan publikasikan fasilitas untuk website tamu.', 'Arrange and publish facilities for the guest website.')}</p><button className={button + ' staff-action-primary'} disabled={busy} onClick={() => { editFacility('new'); }}>{t('Tambah fasilitas', 'Add facility')} <span aria-hidden="true">+</span></button></div>
    {error && <p role="alert">{error} <button className="underline" onClick={() => setReload(value => value + 1)}>{t('Muat ulang', 'Reload')}</button></p>}{notice && <p role="status">{notice}</p>}
    {loading && <p role="status">{t('Memuat fasilitas…', 'Loading facilities…')}</p>}
    {editing && <form className="staff-editor-panel grid gap-3 sm:grid-cols-2" key={editing === 'new' ? 'new' : editing.id} onSubmit={event => void save(event)} onChange={event => {
      const target = event.target;
      if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
          (target.name === 'nameId' || target.name === 'descriptionId') &&
          (translation.nameEn || translation.descriptionEn)) {
        setTranslationStatus(t('Teks Indonesia berubah. Perbarui atau terjemahkan ulang versi Inggris.', 'The Indonesian text changed. Update or retranslate the English version.'));
      }
    }}>
      <h2 className="font-heading text-xl sm:col-span-2">{editing === 'new' ? t('Fasilitas baru', 'New facility') : t('Edit fasilitas', 'Edit facility')}</h2>
      <label className="grid gap-1">{t('Nama Indonesia', 'Indonesian name')}<input className={field} name="nameId" maxLength={120} required defaultValue={editing === 'new' ? '' : editing.nameId} disabled={busy} /></label>
      <label className="grid gap-1 sm:col-span-2">{t('Deskripsi Indonesia', 'Indonesian description')}<textarea className={field + ' py-2'} name="descriptionId" maxLength={4000} rows={4} required defaultValue={editing === 'new' ? '' : editing.descriptionId} disabled={busy} /></label>
      <section className="grid gap-3 border-y border-velora-border py-3 sm:col-span-2" aria-label={t('Terjemahan Inggris', 'English translation')}>
        <div className="flex flex-wrap items-center gap-3">
          <button className={button + ' bg-velora-gold text-[#151515]'} type="button" disabled={busy} onClick={event => void translate(event.currentTarget.form)}>
            {translating ? t('Menerjemahkan…', 'Translating…') : t('Terjemahkan otomatis', 'Translate automatically')}
          </button>
          <button className="min-h-10 text-left text-sm text-velora-gold-text underline underline-offset-4" type="button" aria-expanded={englishOpen} onClick={() => setEnglishOpen(value => !value)}>
            {englishOpen ? t('Sembunyikan terjemahan Inggris', 'Hide English translation') : t('Lihat atau edit terjemahan Inggris', 'View or edit English translation')}
          </button>
        </div>
        {translationError && <p role="alert">{translationError}</p>}
        {translationStatus && <p role="status">{translationStatus}</p>}
        {englishOpen && <div className="grid gap-3">
          <label className="grid gap-1">{t('Nama Inggris', 'English name')}<input className={field} maxLength={120} value={translation.nameEn} disabled={busy} onChange={event => { setTranslation({ ...translation, nameEn: event.target.value }); setTranslationError(''); }} /></label>
          <label className="grid gap-1">{t('Deskripsi Inggris', 'English description')}<textarea className={field + ' py-2'} maxLength={4000} rows={4} value={translation.descriptionEn} disabled={busy} onChange={event => { setTranslation({ ...translation, descriptionEn: event.target.value }); setTranslationError(''); }} /></label>
        </div>}
      </section>
      <label className="grid gap-1">{t('Posisi', 'Position')}<input className={field} name="position" type="number" min="0" max="10000" required defaultValue={editing === 'new' ? rows.length : editing.position} disabled={busy} /></label>
      <label className="flex min-h-11 items-center gap-2 self-end"><input type="checkbox" name="published" defaultChecked={editing === 'new' ? false : editing.published} disabled={busy} />{t('Publikasikan di website', 'Publish on website')}</label>
      {editing !== 'new' && editing.mediaId && <div className="sm:col-span-2"><img className="aspect-[16/7] max-h-64 w-full rounded-lg object-cover" src={`/api/v1/media/${encodeURIComponent(editing.mediaId)}`} alt={english ? editing.nameEn : editing.nameId} loading="lazy" /></div>}
      <label className="grid gap-1 sm:col-span-2">{t('Foto JPEG/PNG/WebP (opsional, maks. 5 MB)', 'JPEG/PNG/WebP photo (optional, max 5 MB)')}<input className={field} name="image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} /></label>
      {editing !== 'new' && editing.mediaId && <label className="flex min-h-11 items-center gap-2 sm:col-span-2"><input type="checkbox" name="removeImage" disabled={busy} />{t('Lepas foto saat menyimpan', 'Remove photo when saving')}</label>}
      <div className="flex gap-2 sm:col-span-2"><button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy}>{saving ? t('Menyimpan…', 'Saving…') : t('Simpan', 'Save')}</button><button className={button} type="button" disabled={busy} onClick={() => setEditing(null)}>{t('Batal', 'Cancel')}</button></div>
    </form>}
    {confirming && <div className="flex flex-wrap items-center gap-2" role="group"><p>{t(`Nonaktifkan ${confirming.nameId}?`, `Deactivate ${confirming.nameEn}?`)}</p><button className={button} disabled={busy} onClick={() => void deactivate()}>{t('Ya, nonaktifkan', 'Deactivate')}</button><button className={button} disabled={busy} onClick={() => setConfirming(null)}>{t('Batal', 'Cancel')}</button></div>}
    {!loading && rows.length === 0 && <div className="staff-empty-state" role="status"><span className="staff-empty-icon" aria-hidden="true">✳</span><div><p className="staff-eyebrow">{t('KONTEN WEBSITE', 'WEBSITE CONTENT')}</p><h2>{t('Belum ada fasilitas', 'No facilities yet')}</h2><p>{t('Tambahkan fasilitas hotel saat informasinya siap ditampilkan kepada calon tamu.', 'Add hotel facilities when their information is ready to show prospective guests.')}</p></div></div>}
    {!loading && rows.length > 0 && <ul className="staff-facility-list">{rows.map(row => <li className="staff-facility-row" key={row.id}>
      {row.mediaId ? <img className="staff-facility-thumb" src={`/api/v1/media/${encodeURIComponent(row.mediaId)}`} alt="" loading="lazy" />
        : <span className="staff-facility-thumb staff-facility-no-photo" aria-hidden="true">—</span>}
      <div className="staff-facility-info">
        <h3>{english ? row.nameEn : row.nameId}</h3>
        <p className="staff-facility-description">{english ? row.descriptionEn : row.descriptionId}</p>
        <p className="staff-facility-meta">{row.published ? t('Terbit', 'Published') : t('Draf', 'Draft')} · {t('Urutan', 'Position')} {row.position}</p>
      </div>
      <div className="staff-facility-actions"><button className="staff-facility-action" disabled={busy} onClick={() => editFacility(row)}>{t('Edit', 'Edit')}</button><button className="staff-facility-action" disabled={busy} onClick={() => { setConfirming(row); setEditing(null); setError(''); }}>{t('Nonaktifkan', 'Deactivate')}</button></div>
    </li>)}</ul>}
    {pages > 1 && <div className="flex items-center gap-2"><button className={button} disabled={page <= 1 || busy} onClick={() => setPage(value => value - 1)}>{t('Sebelumnya', 'Previous')}</button><span>{page} / {pages}</span><button className={button} disabled={page >= pages || busy} onClick={() => setPage(value => value + 1)}>{t('Berikutnya', 'Next')}</button></div>}
  </section>;
}
