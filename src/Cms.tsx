import { TranslateFormFields } from './TranslateFormFields';
import { useEffect, useState, type FormEvent } from 'react';

const sections = {
  hero: ['Banner utama', 'Hero'], about: ['Tentang hotel', 'About'], contact: ['Kontak', 'Contact'],
  benefits: ['Keunggulan', 'Benefits'], facilities: ['Fasilitas', 'Facilities'], faq: ['FAQ', 'FAQ'], footer: ['Footer', 'Footer'],
} as const;
type Section = keyof typeof sections;
type Revision = {
  id: string; sectionKey: Section; locale: 'id' | 'en'; revision: number;
  state: 'DRAFT' | 'PUBLISHED'; structuredContent: { title: string; body: string; imageId?: string; imageAlt?: string };
};
const field = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3 disabled:opacity-50';

export function Cms({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [section, setSection] = useState<Section>('hero');
  const [rows, setRows] = useState<Revision[]>([]);
  const [revision, reload] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<'saved' | 'published' | 'error' | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    void (async () => {
      try {
        const response = await fetch('/api/v1/cms/sections', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (!controller.signal.aborted) { setRows(data); setStatus('ready'); }
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    })();
    return () => controller.abort();
  }, [revision]);

  const draft = rows.find(row => row.sectionKey === section && row.state === 'DRAFT');
  const published = rows.find(row => row.sectionKey === section && row.state === 'PUBLISHED');

  async function post(path: string, payload?: object) {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch('/api/v1/cms/sections' + path, {
        method: 'POST', ...(payload ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {}),
      });
      if (!response.ok) throw new Error();
      setResult(path ? 'published' : 'saved');
      reload(value => value + 1);
    } catch {
      setResult('error');
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const sourceState = draft ? 'DRAFT' : 'PUBLISHED';
    const oldImage = rows.find(row => row.sectionKey === section && row.locale === 'id' && row.state === sourceState)?.structuredContent.imageId;
    const removeImage = form.has('removeImage');
    const file = form.get('image');
    if (file instanceof File && file.size > 5 * 1024 * 1024) {
      setResult('error'); return;
    }
    const altId = String(form.get('imageAltId') ?? '').trim();
    const altEn = String(form.get('imageAltEn') ?? '').trim();
    if ((file instanceof File && file.size > 0 || oldImage && !removeImage) && (!altId || !altEn)) {
      setResult('error'); return;
    }
    void (async () => {
      let uploadedId = '';
      setBusy(true); setResult(null);
      try {
        let imageId = removeImage ? undefined : oldImage;
        if (file instanceof File && file.size > 0) {
          const upload = new FormData(); upload.append('file', file);
          const uploadResponse = await fetch('/api/v1/media', { method: 'POST', credentials: 'same-origin', body: upload });
          if (!uploadResponse.ok) throw new Error();
          const uploaded = await uploadResponse.json();
          uploadedId = uploaded.data.id;
          imageId = uploadedId;
        }
        const content = (locale: 'id' | 'en', titleKey: string, bodyKey: string) => ({
          title: form.get(titleKey), body: form.get(bodyKey),
          ...(imageId ? { imageId, imageAlt: locale === 'id' ? altId : altEn } : {}),
        });
        const response = await fetch('/api/v1/cms/sections', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sectionKey: section,
            id: content('id', 'idTitle', 'idBody'), en: content('en', 'enTitle', 'enBody') }),
        });
        if (!response.ok) throw new Error();
        setResult('saved'); reload(value => value + 1);
      } catch {
        if (uploadedId) await fetch(`/api/v1/media/${encodeURIComponent(uploadedId)}`, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
        setResult('error');
      } finally { setBusy(false); }
    })();
  }

  return <section className="staff-page staff-page-cms">
    <div className="staff-cms-toolbar"><label className="grid max-w-sm gap-1">{t('Bagian website', 'Website section')}
      <select className={field} value={section} disabled={busy} onChange={event => {
        setSection(event.target.value as Section);
        setResult(null);
      }}>
        {Object.entries(sections).map(([key, label]) => <option key={key} value={key}>{label[english ? 1 : 0]}</option>)}
      </select>
    </label><p>{t('Draf dan versi publik dikelola terpisah. Simpan perubahan sebelum menerbitkan.', 'Drafts and published versions are managed separately. Save changes before publishing.')}</p></div>
    {status === 'loading' && <p role="status">{t('Memuat konten…', 'Loading content…')}</p>}
    {status === 'error' && <p role="alert">{t('Konten gagal dimuat.', 'Could not load content.')} <button className={field} onClick={() => reload(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
    {result && <p role={result === 'error' ? 'alert' : 'status'}>{result === 'saved' ? t('Draf tersimpan.', 'Draft saved.') :
      result === 'published' ? t('Konten dipublikasikan.', 'Content published.') :
      t('Perubahan gagal disimpan. Muat ulang bila revisi sudah berubah.', 'Could not save. Reload if the revision changed.')}</p>}
    {status === 'ready' && <>
      <p className="text-sm">{published ? t('Revisi publik', 'Published revision') + ' ' + published.revision : t('Belum dipublikasikan.', 'Unpublished.')}</p>
      <form key={section + ':' + (draft?.id ?? published?.id ?? '')} onSubmit={save} className="staff-cms-editor grid gap-4 sm:grid-cols-2">
        {(['id', 'en'] as const).map(locale => {
          const source = rows.find(row => row.sectionKey === section && row.locale === locale && row.state === (draft ? 'DRAFT' : 'PUBLISHED'));
          return <fieldset key={locale} className="grid gap-2">
            <legend className="font-semibold">{locale === 'id' ? 'Indonesia' : 'English'}</legend>
            <label className="grid gap-1">{t('Judul', 'Title')}<input className={field} name={locale + 'Title'} required maxLength={160} defaultValue={source?.structuredContent.title} /></label>
            <label className="grid gap-1">{t('Isi', 'Body')}<textarea className={field + ' py-2'} name={locale + 'Body'} rows={5} required maxLength={4000} defaultValue={source?.structuredContent.body} /></label>
          </fieldset>;
        })}
        {(() => {
          const imageRevision = rows.find(row => row.sectionKey === section && row.locale === 'id' && row.state === (draft ? 'DRAFT' : 'PUBLISHED'));
          const imageId = imageRevision?.structuredContent.imageId;
          return <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="font-semibold">{t('Foto bagian ini (opsional)', 'Section photo (optional)')}</legend>
            {imageId && <img className="aspect-[16/7] max-h-72 w-full rounded-lg object-cover" src={`/api/v1/media/${encodeURIComponent(imageId)}`} alt={imageRevision?.structuredContent.imageAlt ?? ''} />}
            <label className="grid gap-1">{t('Ganti/tambah gambar (JPEG, PNG, WebP, maks. 5 MB)', 'Replace/add image (JPEG, PNG, WebP, max 5 MB)')}<input className={field} name="image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} /></label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1">{t('Teks alternatif Indonesia', 'Indonesian alternative text')}<input className={field} name="imageAltId" maxLength={240} defaultValue={rows.find(row => row.sectionKey === section && row.locale === 'id' && row.state === (draft ? 'DRAFT' : 'PUBLISHED'))?.structuredContent.imageAlt ?? ''} disabled={busy} /></label>
              <label className="grid gap-1">{t('Teks alternatif Inggris', 'English alternative text')}<input className={field} name="imageAltEn" maxLength={240} defaultValue={rows.find(row => row.sectionKey === section && row.locale === 'en' && row.state === (draft ? 'DRAFT' : 'PUBLISHED'))?.structuredContent.imageAlt ?? ''} disabled={busy} /></label>
            </div>
            {imageId && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="removeImage" disabled={busy} />{t('Hapus foto saat menyimpan draf', 'Remove photo when saving the draft')}</label>}
          </fieldset>;
        })()}
        <TranslateFormFields english={english} disabled={busy} className="sm:col-span-2" fields={[
          { source: 'idTitle', target: 'enTitle' },
          { source: 'idBody', target: 'enBody' },
          { source: 'imageAltId', target: 'imageAltEn', optional: true },
        ]} />
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className={field + ' bg-velora-gold text-[#151515]'} disabled={busy}>{t('Simpan draf', 'Save draft')}</button>
          {draft && <button className={field} type="button" disabled={busy} onClick={() => void post('/' + draft.id + '/publish')}>
            {t('Terbitkan draf tersimpan', 'Publish saved draft')} {draft.revision}
          </button>}
        </div>
      </form>
    </>}
  </section>;
}
