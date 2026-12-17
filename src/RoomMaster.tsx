import { TranslateFormFields } from './TranslateFormFields';
import { useEffect, useState, type FormEvent } from 'react';

type RoomType = {
  id: string; slug: string; nameId: string; nameEn: string; descriptionId: string; descriptionEn: string;
  baseRate: string; capacity: number; sizeM2: number | null; published: boolean; active: boolean;
};
type Room = {
  id: string; number: string; floor: number; physicalStatus: string; retiredAt: string | null; version: number;
  roomType: Pick<RoomType, 'id' | 'nameId' | 'nameEn'> & {
    roomImageByRoomType: { mediaId: string; altId: string; altEn: string }[];
  };
};
type GalleryImage = {
  id: string; mediaId: string; url: string; position: number; altId: string; altEn: string;
  media: { byteSize: number; width: number; height: number; md5Checksum: string };
};
type RoomTypeInput = {
  slug: string; nameId: string; nameEn: string; descriptionId: string; descriptionEn: string;
  capacity: number; sizeM2: number | null; baseRate: string; published: boolean;
};
const statuses: Record<string, [string, string]> = {
  READY: ['Siap', 'Ready'], CLEANING: ['Dibersihkan', 'Cleaning'],
  MAINTENANCE: ['Pemeliharaan', 'Maintenance'], OUT_OF_SERVICE: ['Tidak beroperasi', 'Out of service'],
};

function RoomTypeGallery({ roomTypeId, english, onClose }: { roomTypeId: string; english: boolean; onClose: () => void }) {
  const t = (id: string, en: string) => english ? en : id;
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const input = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
  const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    void fetch(`/api/v1/room-types/${encodeURIComponent(roomTypeId)}/images`, { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setImages(result.data);
      })
      .catch(() => { if (!controller.signal.aborted) setError(t('Galeri gagal dimuat.', 'Could not load the gallery.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [roomTypeId, reload, english]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || images.length >= 12) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) {
      setError(t('Pilih gambar di bawah 5 MB.', 'Choose an image under 5 MB.'));
      return;
    }
    setBusy(true); setError(''); setNotice('');
    let mediaId = '';
    try {
      const upload = new FormData(); upload.append('file', file);
      const uploadResponse = await fetch('/api/v1/media', { method: 'POST', credentials: 'same-origin', body: upload });
      if (!uploadResponse.ok) throw new Error('upload');
      const uploaded = await uploadResponse.json();
      mediaId = uploaded.data.id;
      const attachResponse = await fetch(`/api/v1/room-types/${encodeURIComponent(roomTypeId)}/images`, {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaId, position: images.length,
          altId: String(data.get('altId') ?? '').trim(), altEn: String(data.get('altEn') ?? '').trim() }),
      });
      if (!attachResponse.ok) {
        await fetch(`/api/v1/media/${encodeURIComponent(mediaId)}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
        throw new Error(attachResponse.status === 409 ? 'conflict' : 'attach');
      }
      setNotice(t(`Foto diunggah sebagai WebP. MD5 checksum: ${uploaded.data.md5Checksum}`, `Photo uploaded as WebP. MD5 checksum: ${uploaded.data.md5Checksum}`));
      form.reset(); setReload(value => value + 1);
    } catch (reason) {
      setError(reason instanceof Error && reason.message === 'conflict'
        ? t('Galeri berubah atau sudah mencapai 12 foto. Muat ulang lalu coba lagi.', 'The gallery changed or already has 12 photos. Reload and retry.')
        : t('Gambar gagal diunggah atau ditautkan.', 'Could not upload or attach the image.'));
    } finally { setBusy(false); }
  }

  async function update(event: FormEvent<HTMLFormElement>, image: GalleryImage) {
    event.preventDefault(); if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/v1/room-types/${encodeURIComponent(roomTypeId)}/images/${encodeURIComponent(image.id)}`, {
        method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position: Number(data.get('position')), altId: String(data.get('altId')).trim(), altEn: String(data.get('altEn')).trim() }),
      });
      if (!response.ok) throw new Error();
      setNotice(t('Urutan dan teks alternatif diperbarui.', 'Order and alternative text updated.'));
      setReload(value => value + 1);
    } catch { setError(t('Foto belum dapat diperbarui.', 'Could not update this image.')); }
    finally { setBusy(false); }
  }

  async function remove(image: GalleryImage) {
    if (busy || !window.confirm(t('Hapus tautan foto ini dari tipe kamar?', 'Remove this photo from the room type?'))) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/v1/room-types/${encodeURIComponent(roomTypeId)}/images/${encodeURIComponent(image.id)}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!response.ok) throw new Error();
      await fetch(`/api/v1/media/${encodeURIComponent(image.mediaId)}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
      setNotice(t('Foto dilepas dari tipe kamar. File bersama tetap dipertahankan.', 'Photo removed from this room type. Shared files are retained.'));
      setReload(value => value + 1);
    } catch { setError(t('Foto belum dapat dihapus.', 'Could not remove this image.')); }
    finally { setBusy(false); }
  }

  return <section className="staff-card grid gap-4" aria-label={t('Galeri tipe kamar', 'Room type gallery')}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-xl">{t('Foto tipe kamar', 'Room type photos')} · {images.length}/12</h2><button className={button} type="button" onClick={onClose}>{t('Tutup', 'Close')}</button></div>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}{loading && <p role="status">{t('Memuat foto…', 'Loading photos…')}</p>}
    {!loading && images.map(image => <form className="grid gap-3 border-t border-velora-border pt-3 sm:grid-cols-[10rem_1fr_auto]" key={image.id} onSubmit={event => void update(event, image)}>
      <img className="aspect-[4/3] w-full rounded-lg object-cover" src={`/api/v1/media/${encodeURIComponent(image.mediaId)}`} alt={english ? image.altEn : image.altId} loading="lazy" />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1">{t('Teks alternatif Indonesia', 'Indonesian alternative text')}<input className={input} name="altId" maxLength={240} required defaultValue={image.altId} /></label>
        <label className="grid gap-1">{t('Teks alternatif Inggris', 'English alternative text')}<input className={input} name="altEn" maxLength={240} required defaultValue={image.altEn} /></label>
        <TranslateFormFields english={english} disabled={busy} className="sm:col-span-2" fields={[{ source: 'altId', target: 'altEn' }]} />
        <label className="grid gap-1">{t('Urutan', 'Position')}<input className={input} name="position" type="number" min="0" max="1000" required defaultValue={image.position} /></label>
        <p className="self-end text-xs text-velora-muted">{image.media.width}×{image.media.height} · {Math.ceil(image.media.byteSize / 1024)} KB<br />MD5: {image.media.md5Checksum}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2"><button className={button} disabled={busy}>{t('Simpan', 'Save')}</button><button className={button} type="button" disabled={busy} onClick={() => void remove(image)}>{t('Lepas', 'Remove')}</button></div>
    </form>)}
    {!loading && images.length < 12 && <form className="grid gap-3 border-t border-velora-border pt-4 sm:grid-cols-2" onSubmit={event => void add(event)}>
      <label className="grid gap-1 sm:col-span-2">{t('Pilih JPEG, PNG, atau WebP (maks. 5 MB)', 'Choose JPEG, PNG, or WebP (max 5 MB)')}<input className={input} name="file" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} /></label>
      <label className="grid gap-1">{t('Teks alternatif Indonesia', 'Indonesian alternative text')}<input className={input} name="altId" maxLength={240} required disabled={busy} /></label>
      <label className="grid gap-1">{t('Teks alternatif Inggris', 'English alternative text')}<input className={input} name="altEn" maxLength={240} required disabled={busy} /></label>
      <TranslateFormFields english={english} disabled={busy} className="sm:col-span-2" fields={[{ source: 'altId', target: 'altEn' }]} />
      <div className="sm:col-span-2"><button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy}>{busy ? t('Mengunggah dan memproses…', 'Uploading and processing…') : t('Unggah foto', 'Upload photo')}</button></div>
    </form>}
  </section>;
}

function roomTypeSlug(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
}

function RoomTypeEditor({ type, english, busy, onSave, onCancel }: {
  type: RoomType | null; english: boolean; busy: boolean;
  onSave: (fields: RoomTypeInput) => void; onCancel: () => void;
}) {
  const t = (id: string, en: string) => english ? en : id;
  const [slug, setSlug] = useState(type?.slug ?? '');
  const [nameId, setNameId] = useState(type?.nameId ?? '');
  const [nameEn, setNameEn] = useState(type?.nameEn ?? '');
  const [descriptionId, setDescriptionId] = useState(type?.descriptionId ?? '');
  const [descriptionEn, setDescriptionEn] = useState(type?.descriptionEn ?? '');
  const [baseRate, setBaseRate] = useState(type?.baseRate ?? '');
  const [capacity, setCapacity] = useState(String(type?.capacity ?? 1));
  const [sizeM2, setSizeM2] = useState(type?.sizeM2 == null ? '' : String(type.sizeM2));
  const [published, setPublished] = useState(type?.published ?? false);
  const [englishOpen, setEnglishOpen] = useState(Boolean(type));
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [translatedSource, setTranslatedSource] = useState<{ nameId: string; descriptionId: string } | null>(null);
  const fieldClass = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
  const buttonClass = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';
  const staleTranslation = translatedSource !== null &&
    (translatedSource.nameId !== nameId.trim() || translatedSource.descriptionId !== descriptionId.trim());

  async function translate() {
    if (busy || translating) return;
    if (!nameId.trim()) {
      setEnglishOpen(true);
      setError(t('Isi nama kamar Indonesia terlebih dahulu.', 'Enter the Indonesian room type name first.'));
      return;
    }
    setTranslating(true); setError(null); setNotice(null);
    try {
      const response = await fetch('/api/v1/room-types/translate', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nameId, descriptionId }),
      });
      if (!response.ok) {
        setError(response.status === 503
          ? t('LibreTranslate belum terhubung. Nyalakan servicenya lalu coba lagi.', 'LibreTranslate is unavailable. Start the service and try again.')
          : t('Terjemahan gagal dibuat. Coba lagi.', 'Could not create the translation. Try again.'));
        return;
      }
      const result = await response.json() as { data?: { nameEn?: unknown; descriptionEn?: unknown } };
      if (typeof result.data?.nameEn !== 'string' || typeof result.data.descriptionEn !== 'string') throw new Error('Invalid translation response');
      setNameEn(result.data.nameEn); setDescriptionEn(result.data.descriptionEn);
      setTranslatedSource({ nameId: nameId.trim(), descriptionId: descriptionId.trim() });
      setEnglishOpen(true);
      setNotice(t('Terjemahan siap. Tinjau dan koreksi sebelum disimpan.', 'Translation ready. Review and edit it before saving.'));
    } catch {
      setError(t('Terjemahan gagal. Pastikan LibreTranslate berjalan lalu coba lagi.', 'Translation failed. Make sure LibreTranslate is running and try again.'));
    } finally {
      setTranslating(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || translating) return;
    if (!nameEn.trim()) {
      setEnglishOpen(true);
      setError(t('Buat terjemahan otomatis atau isi nama Inggris sebelum menyimpan.', 'Generate or enter the English name before saving.'));
      return;
    }
    const nextSlug = type ? slug : roomTypeSlug(nameId);
    if (!nextSlug) {
      setError(t('Nama kamar harus menghasilkan slug yang valid.', 'The room type name must produce a valid slug.'));
      return;
    }
    const rate = baseRate.trim();
    // Three-digit groups are Indonesia's thousands separators. Keep API decimals intact.
    const normalizedRate = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(rate)
      ? rate.replace(/\./g, '').replace(',', '.')
      : rate.replace(',', '.');
    if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(normalizedRate) || Number(normalizedRate) <= 0) {
      setError(t('Tarif harus lebih dari Rp0. Contoh: 650000 atau 650.000.', 'Enter a rate above IDR 0, for example 650000 or 650.000.'));
      return;
    }
    setError(null);
    onSave({
      slug: nextSlug, nameId: nameId.trim(), nameEn: nameEn.trim(),
      descriptionId: descriptionId.trim(), descriptionEn: descriptionEn.trim(),
      capacity: Number(capacity), sizeM2: sizeM2 ? Number(sizeM2) : null,
      baseRate: normalizedRate, published,
    });
  }

  return <form className="staff-editor-panel grid gap-3 sm:grid-cols-2" onSubmit={submit}>
    <h2 className="sm:col-span-2 font-heading text-xl">{type ? t('Edit tipe kamar', 'Edit room type') : t('Tambah tipe kamar', 'Add room type')}</h2>
    <p className="sm:col-span-2 -mt-2 text-sm text-velora-muted">{t('Isi data kamar dalam Bahasa Indonesia. Slug dibuat otomatis.', 'Enter the room details in Indonesian. The slug is generated automatically.')}</p>
    <label className="grid gap-1">{t('Nama tipe kamar (Indonesia)', 'Room type name (Indonesian)')}<input className={fieldClass} name="nameId" maxLength={120} required value={nameId} disabled={busy || translating} onChange={event => { const value = event.target.value; setNameId(value); if (!type) setSlug(roomTypeSlug(value)); }} /></label>
    <label className="grid gap-1">{t('Tarif per malam (IDR)', 'Nightly rate (IDR)')}<input className={fieldClass} name="baseRate" inputMode="decimal" maxLength={18} required value={baseRate} disabled={busy || translating} onChange={event => setBaseRate(event.target.value)} /></label>
    <p className="sm:col-span-2 -mt-1 text-xs text-velora-muted">{t('Slug otomatis', 'Automatic slug')}: <code>{slug || '—'}</code></p>
    <label className="sm:col-span-2 grid gap-1">{t('Deskripsi Indonesia', 'Indonesian description')}<textarea className={fieldClass + ' py-2'} name="descriptionId" maxLength={5000} rows={3} value={descriptionId} disabled={busy || translating} onChange={event => setDescriptionId(event.target.value)} /></label>
    <label className="grid gap-1">{t('Kapasitas (tamu)', 'Capacity (guests)')}<input className={fieldClass} type="number" name="capacity" min="1" max="30" required value={capacity} disabled={busy || translating} onChange={event => setCapacity(event.target.value)} /></label>
    <label className="grid gap-1">{t('Luas (m²)', 'Area (m²)')}<input className={fieldClass} type="number" name="sizeM2" min="1" max="10000" value={sizeM2} disabled={busy || translating} onChange={event => setSizeM2(event.target.value)} /></label>

    <section className="sm:col-span-2 grid gap-3 border-y border-velora-border py-3" aria-label={t('Terjemahan Inggris', 'English translation')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-medium">{t('Bahasa Inggris', 'English')}</h3><p className="text-sm text-velora-muted">{t('Terjemahkan otomatis, lalu periksa hasilnya.', 'Translate automatically, then review the result.')}</p></div>
        <button className={buttonClass + ' bg-velora-gold text-[#151515]'} type="button" disabled={busy || translating || !nameId.trim()} onClick={() => void translate()}>{translating ? t('Menerjemahkan…', 'Translating…') : t('Terjemahkan otomatis', 'Translate automatically')}</button>
      </div>
      {notice && <p role="status" className="text-sm text-velora-success">{notice}</p>}
      {staleTranslation && <p role="status" className="text-sm text-velora-warning">{t('Teks Indonesia berubah setelah diterjemahkan. Terjemahkan ulang atau sesuaikan versi Inggris.', 'The Indonesian text changed after translation. Translate again or update the English version.')}</p>}
      {error && <p role="alert" className="text-sm text-velora-danger">{error}</p>}
      <button className="min-h-10 w-fit text-left text-sm text-velora-gold-text underline underline-offset-4" type="button" aria-expanded={englishOpen} onClick={() => setEnglishOpen(value => !value)}>{englishOpen ? t('Sembunyikan terjemahan Inggris', 'Hide English translation') : t('Lihat atau edit terjemahan Inggris', 'View or edit English translation')}</button>
      {englishOpen && <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">{t('Nama Inggris', 'English name')}<input className={fieldClass} name="nameEn" maxLength={120} required value={nameEn} disabled={busy || translating} onChange={event => setNameEn(event.target.value)} /></label>
        <label className="grid gap-1 sm:col-span-2">{t('Deskripsi Inggris', 'English description')}<textarea className={fieldClass + ' py-2'} name="descriptionEn" maxLength={5000} rows={3} value={descriptionEn} disabled={busy || translating} onChange={event => setDescriptionEn(event.target.value)} /></label>
      </div>}
    </section>

    <label className="sm:col-span-2 flex min-h-11 items-center gap-2"><input type="checkbox" name="published" checked={published} disabled={busy || translating} onChange={event => setPublished(event.target.checked)} />{t('Tampilkan di katalog publik', 'Show in public catalog')}</label>
    <div className="sm:col-span-2 flex gap-2 border-t border-velora-border pt-3">
      <button className={buttonClass + ' bg-velora-gold text-[#151515]'} disabled={busy || translating}>{busy ? t('Menyimpan…', 'Saving…') : t('Simpan', 'Save')}</button>
      <button className={buttonClass} type="button" disabled={busy || translating} onClick={onCancel}>{t('Batal', 'Cancel')}</button>
    </div>
  </form>;
}

export function RoomMaster({ english, canEdit, canCompleteCleaning }: {
  english: boolean; canEdit: boolean; canCompleteCleaning: boolean;
}) {
  const t = (id: string, en: string) => english ? en : id;
  const [section, setSection] = useState<'rooms' | 'room-types'>('rooms');
  const [rows, setRows] = useState<{ rooms: Room[]; types: RoomType[] }>({ rooms: [], types: [] });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Room | RoomType | 'new' | null>(null);
  const [confirming, setConfirming] = useState<Room | RoomType | null>(null);
  const [galleryId, setGalleryId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<'load' | 'mutation' | 'conflict' | 'invalid' | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    async function load() {
      try {
        const types: RoomType[] = [];
        if (section === 'rooms' && canEdit) {
          let typePages = 1;
          for (let typePage = 1; typePage <= typePages; typePage++) {
            const response = await fetch(`/api/v1/room-types?limit=100&page=${typePage}`, { signal: controller.signal });
            if (!response.ok) throw new Error();
            const result = await response.json();
            types.push(...result.data);
            typePages = result.meta.totalPages;
          }
        }
        const response = await fetch(`/api/v1/${section}?page=${page}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) {
          setRows({ types: section === 'rooms' ? types : result.data, rooms: section === 'rooms' ? result.data : [] });
          setPages(result.meta.totalPages);
        }
      } catch {
        if (!controller.signal.aborted) setError('load');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [section, page, revision, canEdit]);

  const current = section === 'rooms' ? rows.rooms : rows.types;
  const showActions = canEdit || (section === 'rooms' && canCompleteCleaning);
  const [cleanedRoom, setCleanedRoom] = useState('');
  const room = editing && editing !== 'new' && 'roomType' in editing ? editing : null;
  const type = editing && editing !== 'new' && 'slug' in editing ? editing : null;
  const availableTypes = rows.types.filter(item => item.active);
  const errors = {
    load: t('Daftar gagal dimuat.', 'Could not load the list.'),
    mutation: t('Perubahan gagal disimpan.', 'Could not save the change.'),
    conflict: t('Data sudah dipakai atau ada konflik dengan perubahan lain.', 'The record is in use or conflicts with another change.'),
    invalid: t('Periksa kembali isian formulir.', 'Check the form fields.'),
  };

  async function mutate(method: string, id?: string, data?: object) {
    if (busy || !canEdit) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/${section}${id ? '/' + encodeURIComponent(id) : ''}`, {
        method, ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}),
      });
      if (!response.ok) {
        setError(response.status === 409 ? 'conflict' : response.status === 400 ? 'invalid' : 'mutation');
        return;
      }
      setEditing(null);
      setConfirming(null);
      setRevision(value => value + 1);
    } catch {
      setError('mutation');
    } finally {
      setBusy(false);
    }
  }

  async function completeCleaning(room: Room) {
    if (!canCompleteCleaning || busy || room.physicalStatus !== 'CLEANING' || room.retiredAt) return;
    setBusy(true);
    setError(null);
    setCleanedRoom('');
    try {
      const response = await fetch('/api/v1/rooms/' + encodeURIComponent(room.id) + '/condition', {
        method: 'PATCH', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ physicalStatus: 'READY', version: room.version, reason: 'Cleaning completed' }),
      });
      if (!response.ok) {
        setError(response.status === 409 ? 'conflict' : 'mutation');
        return;
      }
      setCleanedRoom(room.number);
      setRevision(value => value + 1);
    } catch {
      setError('mutation');
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? '');
    const id = editing && editing !== 'new' ? editing.id : undefined;
    const fields = { number: value('number'), floor: Number(value('floor')), roomTypeId: value('roomTypeId') };
    void mutate(id ? 'PATCH' : 'POST', id, fields);
  }

  const fieldClass = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
  const buttonClass = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

  return (
    <section className="staff-page staff-page-rooms">
      {cleanedRoom && <p role="status">{t(`Kamar ${cleanedRoom} sudah siap digunakan.`, `Room ${cleanedRoom} is ready for use.`)}</p>}
      <div className="staff-page-toolbar">
        <div className="staff-segmented-control">
        {(['rooms', 'room-types'] as const).map(item => (
          <button className={section === item ? 'is-active' : ''} key={item} aria-pressed={section === item} disabled={busy}
            onClick={() => { setSection(item); setPage(1); setEditing(null); setConfirming(null); setGalleryId(null); }}>
            {item === 'rooms' ? t('Kamar', 'Rooms') : t('Tipe kamar', 'Room types')}
          </button>
        ))}
        </div>
        {canEdit && !loading && (section !== 'rooms' || availableTypes.length > 0) &&
          <button className="staff-action-primary" disabled={busy}
            onClick={() => { setEditing('new'); setConfirming(null); setError(null); }}>{section === 'rooms' ? t('Tambah kamar', 'Add room') : t('Tambah tipe kamar', 'Add room type')} <span aria-hidden="true">+</span></button>}
      </div>
      {loading && <p role="status">{t('Memuat data…', 'Loading data…')}</p>}
      {error && <p role="alert">{errors[error]} {error === 'load' &&
        <button className={buttonClass} onClick={() => setRevision(value => value + 1)}>{t('Coba lagi', 'Retry')}</button>}</p>}
      {editing && canEdit && section === 'rooms' && (
        <form className="staff-editor-panel grid gap-3 sm:grid-cols-2" key={editing === 'new' ? section : editing.id} onSubmit={save}>
            <label className="grid gap-1">{t('Nomor kamar', 'Room number')}<input className={fieldClass} name="number" maxLength={20} required defaultValue={room?.number} /></label>
            <label className="grid gap-1">{t('Lantai', 'Floor')}<input className={fieldClass} type="number" name="floor" min={-10} max={200} required defaultValue={room?.floor} /></label>
            <label className="grid gap-1">{t('Tipe kamar', 'Room type')}
              <select className={fieldClass} name="roomTypeId" required defaultValue={room?.roomType.id}>
                {availableTypes.map(item => <option key={item.id} value={item.id}>{english ? item.nameEn : item.nameId}</option>)}
              </select>
            </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className={buttonClass + ' bg-velora-gold text-[#151515]'} disabled={busy}>{t('Simpan', 'Save')}</button>
            <button className={buttonClass} type="button" disabled={busy} onClick={() => setEditing(null)}>{t('Batal', 'Cancel')}</button>
          </div>
        </form>
      )}
      {editing && canEdit && section === 'room-types' && <RoomTypeEditor key={type?.id ?? 'new-room-type'} type={type} english={english} busy={busy}
        onCancel={() => setEditing(null)} onSave={fields => void mutate(type ? 'PATCH' : 'POST', type?.id, fields)} />}
      {confirming && <div className="staff-inline-confirmation space-y-2" role="group" aria-label={t('Konfirmasi nonaktifkan', 'Confirm deactivation')}>
        <p>{t('Nonaktifkan data ini? Riwayatnya tetap tersimpan.', 'Deactivate this record? Its history will be preserved.')}</p>
        <button className={buttonClass} disabled={busy} onClick={() => void mutate('DELETE', confirming.id)}>{t('Ya, nonaktifkan', 'Deactivate')}</button>{' '}
        <button className={buttonClass} disabled={busy} onClick={() => setConfirming(null)}>{t('Batal', 'Cancel')}</button>
      </div>}
      {!loading && error !== 'load' && (current.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead><tr>
              <th className="p-2">{section === 'rooms' ? t('Kamar', 'Room') : t('Tipe kamar', 'Room type')}</th>
              <th className="p-2">{section === 'rooms' ? t('Lantai', 'Floor') : t('Tarif per malam', 'Nightly rate')}</th>
              <th className="p-2">{t('Status', 'Status')}</th>
              {showActions && <th className="p-2">{t('Aksi', 'Actions')}</th>}
            </tr></thead>
            <tbody>{current.map(item => {
              const inactive = 'roomType' in item ? Boolean(item.retiredAt) : !item.active;
              const name = 'roomType' in item ? `${item.number} · ${english ? item.roomType.nameEn : item.roomType.nameId}` : english ? item.nameEn : item.nameId;
              return <tr key={item.id} className="border-t border-velora-border">
                <th className="p-2 font-medium" scope="row">{'roomType' in item ? <span className="staff-room-identity">
                  {item.roomType.roomImageByRoomType[0] ? <img className="staff-room-thumb" src={`/api/v1/public/media/${encodeURIComponent(item.roomType.roomImageByRoomType[0].mediaId)}`} alt="" loading="lazy" /> : <span className="staff-room-thumb staff-room-thumb--empty" aria-hidden="true">—</span>}
                  <span>{name}</span>
                </span> : name}</th>
                <td className="p-2">{'roomType' in item ? item.floor : new Intl.NumberFormat(english ? 'en-ID' : 'id-ID', { style: 'currency', currency: 'IDR' }).format(Number(item.baseRate))}</td>
                <td className="p-2">{inactive ? t('Nonaktif', 'Inactive') : 'roomType' in item ? statuses[item.physicalStatus]?.[english ? 1 : 0] ?? item.physicalStatus : item.published ? t('Publik', 'Published') : t('Internal', 'Internal')}</td>
                {showActions && <td className="p-2">{!inactive && <div className="flex flex-wrap gap-2">
                  {canCompleteCleaning && 'roomType' in item && item.physicalStatus === 'CLEANING' &&
                    <button type="button" className={buttonClass} disabled={busy} onClick={() => void completeCleaning(item)}>{t('Selesai dibersihkan', 'Complete cleaning')}</button>}
                  {canEdit && <>
                  {!('roomType' in item) && <button className={buttonClass} disabled={busy} onClick={() => { setGalleryId(item.id); setEditing(null); setConfirming(null); }}>{t('Foto', 'Photos')}</button>}
                  <button className={buttonClass} aria-label={`${t('Edit', 'Edit')} ${name}`} disabled={busy} onClick={() => { setEditing(item); setConfirming(null); setError(null); }}>{t('Edit', 'Edit')}</button>
                  <button className={buttonClass} aria-label={`${t('Nonaktifkan', 'Deactivate')} ${name}`} disabled={busy} onClick={() => { setConfirming(item); setEditing(null); setError(null); }}>{t('Nonaktifkan', 'Deactivate')}</button>
                  </>}
                </div>}</td>}
              </tr>;
            })}</tbody>
          </table>
        </div>
      ) : <div className="staff-empty-state" role="status"><span className="staff-empty-icon" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M6 35V19m0 9h36v7m0 0V23a5 5 0 0 0-5-5H25v10M6 28h19m-14-9v-4a4 4 0 0 0-4-4H6" /></svg></span><div><p className="staff-eyebrow">{section === 'rooms' ? t('INVENTARIS', 'INVENTORY') : t('KATEGORI KAMAR', 'ROOM CATEGORIES')}</p><h2>{section === 'rooms' ? t('Belum ada kamar terdaftar', 'No rooms have been added') : t('Belum ada tipe kamar', 'No room types yet')}</h2><p>{section === 'rooms' ? availableTypes.length === 0 ? t('Tambahkan tipe kamar terlebih dahulu, lalu daftarkan unit kamarnya.', 'Add a room type first, then register its room units.') : t('Kamar yang ditambahkan akan muncul di daftar inventaris ini.', 'Rooms you add will appear in this inventory.') : t('Buat tipe kamar sebelum mendaftarkan unit dan tarifnya.', 'Create a room type before registering its units and rates.')}</p></div></div>)}
      {galleryId && canEdit && section === 'room-types' && <RoomTypeGallery roomTypeId={galleryId} english={english} onClose={() => setGalleryId(null)} />}
      {pages > 1 && <div className="flex items-center gap-2">
        <button className={buttonClass} disabled={page <= 1 || busy || loading} onClick={() => setPage(page - 1)}>{t('Sebelumnya', 'Previous')}</button>
        <span>{page} / {pages}</span>
        <button className={buttonClass} disabled={page >= pages || busy || loading} onClick={() => setPage(page + 1)}>{t('Berikutnya', 'Next')}</button>
      </div>}
    </section>
  );
}
