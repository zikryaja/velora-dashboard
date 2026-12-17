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
  const [busy, setBusy] = useState(false);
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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || !editing) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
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
        nameId: String(fields.get('nameId') ?? '').trim(), nameEn: String(fields.get('nameEn') ?? '').trim(),
        descriptionId: String(fields.get('descriptionId') ?? '').trim(), descriptionEn: String(fields.get('descriptionEn') ?? '').trim(),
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
    <div className="staff-page-toolbar"><p>{t('Susun dan publikasikan fasilitas untuk website tamu.', 'Arrange and publish facilities for the guest website.')}</p><button className={button + ' staff-action-primary'} disabled={busy} onClick={() => { setEditing('new'); setConfirming(null); setError(''); }}>{t('Tambah fasilitas', 'Add facility')} <span aria-hidden="true">+</span></button></div>
    {error && <p role="alert">{error} <button className="underline" onClick={() => setReload(value => value + 1)}>{t('Muat ulang', 'Reload')}</button></p>}{notice && <p role="status">{notice}</p>}
    {loading && <p role="status">{t('Memuat fasilitas…', 'Loading facilities…')}</p>}
    {editing && <form className="staff-editor-panel grid gap-3 sm:grid-cols-2" key={editing === 'new' ? 'new' : editing.id} onSubmit={event => void save(event)}>
      <h2 className="font-heading text-xl sm:col-span-2">{editing === 'new' ? t('Fasilitas baru', 'New facility') : t('Edit fasilitas', 'Edit facility')}</h2>
      <label className="grid gap-1">{t('Nama Indonesia', 'Indonesian name')}<input className={field} name="nameId" maxLength={120} required defaultValue={editing === 'new' ? '' : editing.nameId} disabled={busy} /></label>
      <label className="grid gap-1">{t('Nama Inggris', 'English name')}<input className={field} name="nameEn" maxLength={120} required defaultValue={editing === 'new' ? '' : editing.nameEn} disabled={busy} /></label>
      <label className="grid gap-1">{t('Deskripsi Indonesia', 'Indonesian description')}<textarea className={field + ' py-2'} name="descriptionId" maxLength={4000} rows={4} required defaultValue={editing === 'new' ? '' : editing.descriptionId} disabled={busy} /></label>
      <label className="grid gap-1">{t('Deskripsi Inggris', 'English description')}<textarea className={field + ' py-2'} name="descriptionEn" maxLength={4000} rows={4} required defaultValue={editing === 'new' ? '' : editing.descriptionEn} disabled={busy} /></label>
      <label className="grid gap-1">{t('Posisi', 'Position')}<input className={field} name="position" type="number" min="0" max="10000" required defaultValue={editing === 'new' ? rows.length : editing.position} disabled={busy} /></label>
      <label className="flex min-h-11 items-center gap-2 self-end"><input type="checkbox" name="published" defaultChecked={editing === 'new' ? false : editing.published} disabled={busy} />{t('Publikasikan di website', 'Publish on website')}</label>
      {editing !== 'new' && editing.mediaId && <div className="sm:col-span-2"><img className="aspect-[16/7] max-h-64 w-full rounded-lg object-cover" src={`/api/v1/media/${encodeURIComponent(editing.mediaId)}`} alt={english ? editing.nameEn : editing.nameId} loading="lazy" /></div>}
      <label className="grid gap-1 sm:col-span-2">{t('Foto JPEG/PNG/WebP (opsional, maks. 5 MB)', 'JPEG/PNG/WebP photo (optional, max 5 MB)')}<input className={field} name="image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} /></label>
      {editing !== 'new' && editing.mediaId && <label className="flex min-h-11 items-center gap-2 sm:col-span-2"><input type="checkbox" name="removeImage" disabled={busy} />{t('Lepas foto saat menyimpan', 'Remove photo when saving')}</label>}
      <div className="flex gap-2 sm:col-span-2"><button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy}>{busy ? t('Menyimpan…', 'Saving…') : t('Simpan', 'Save')}</button><button className={button} type="button" disabled={busy} onClick={() => setEditing(null)}>{t('Batal', 'Cancel')}</button></div>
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
      <div className="staff-facility-actions"><button className="staff-facility-action" disabled={busy} onClick={() => { setEditing(row); setConfirming(null); setError(''); }}>{t('Edit', 'Edit')}</button><button className="staff-facility-action" disabled={busy} onClick={() => { setConfirming(row); setEditing(null); setError(''); }}>{t('Nonaktifkan', 'Deactivate')}</button></div>
    </li>)}</ul>}
    {pages > 1 && <div className="flex items-center gap-2"><button className={button} disabled={page <= 1 || busy} onClick={() => setPage(value => value - 1)}>{t('Sebelumnya', 'Previous')}</button><span>{page} / {pages}</span><button className={button} disabled={page >= pages || busy} onClick={() => setPage(value => value + 1)}>{t('Berikutnya', 'Next')}</button></div>}
  </section>;
}
