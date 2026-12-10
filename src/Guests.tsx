import { useEffect, useState, type FormEvent } from 'react';

type GuestRow = { id: string; fullName: string; updatedAt: string };
type Guest = GuestRow & { email: string | null; phone: string | null; reservationByGuest: {
  id: string; bookingCode: string; status: string; checkInDate: string; checkOutDate: string;
}[] };
const field = 'min-h-11 w-full rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

export function Guests({ english, isAdmin }: { english: boolean; isAdmin: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [rows, setRows] = useState<GuestRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [guest, setGuest] = useState<Guest | null>(null);
  const [revision, setRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      const query = new URLSearchParams({ page: String(page), limit: '25' });
      if (search.trim()) query.set('search', search.trim());
      void fetch(`/api/v1/guests?${query}`, { credentials: 'same-origin', signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error();
          const result = await response.json();
          if (controller.signal.aborted) return;
          setRows(result.data);
          setPages(Math.max(1, result.meta.totalPages));
          setSelectedId(current => current && result.data.some((row: GuestRow) => row.id === current)
            ? current : result.data[0]?.id ?? '');
        })
        .catch(() => { if (!controller.signal.aborted) setError(t('Daftar tamu gagal dimuat.', 'Could not load the guest list.')); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [page, search, revision, english]);

  useEffect(() => {
    setCreating(false);
    setEditing(false);
    setError('');
    if (!selectedId) { setGuest(null); setDetailLoading(false); return; }
    const controller = new AbortController();
    setGuest(null);
    setDetailLoading(true);
    void fetch(`/api/v1/guests/${encodeURIComponent(selectedId)}`, { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setGuest(result.data);
      })
      .catch(() => { if (!controller.signal.aborted) setError(t('Detail tamu gagal dimuat.', 'Could not load guest details.')); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [selectedId, revision, english]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const fullName = String(fields.get('fullName') ?? '').trim();
    const emailValue = String(fields.get('email') ?? '').trim();
    const phoneValue = String(fields.get('phone') ?? '').trim();
    const body = creating
      ? { fullName, email: emailValue || null, phone: phoneValue || null }
      : { updatedAt: guest?.updatedAt, fullName, email: emailValue || null, phone: phoneValue || null };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/v1/guests${creating ? '' : '/' + encodeURIComponent(selectedId)}`, {
        method: creating ? 'POST' : 'PATCH', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(response.status === 409
          ? t('Data tamu berubah. Batalkan edit, muat ulang detail, lalu coba lagi.', 'Guest data changed. Cancel editing, reload details, then retry.')
          : t('Data tamu belum tersimpan. Periksa nama, email, dan nomor telepon.', 'Guest data was not saved. Check the name, email, and phone number.'));
        if (response.status === 409) setRevision(value => value + 1);
        return;
      }
      const result = await response.json();
      setSelectedId(result.data.id);
      if (creating) { setSearch(fullName); setPage(1); }
      setCreating(false);
      setEditing(false);
      setNotice(creating ? t('Tamu berhasil ditambahkan.', 'Guest added.') : t('Data tamu berhasil diperbarui.', 'Guest details updated.'));
      setRevision(value => value + 1);
    } catch {
      setError(t('Layanan tamu tidak dapat diakses.', 'Guest service is unavailable.'));
    } finally {
      setBusy(false);
    }
  }

  async function anonymize() {
    if (!isAdmin || !guest || busy) return;
    const confirmed = window.confirm(t(
      `Anonimkan ${guest.fullName}? Nama dan kontak akan dihapus. Ini hanya bisa dilakukan jika tamu belum memiliki riwayat reservasi.`,
      `Anonymize ${guest.fullName}? Their name and contact details will be removed. This is only allowed when they have no reservation history.`,
    ));
    if (!confirmed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/v1/guests/${encodeURIComponent(guest.id)}`, {
        method: 'DELETE', credentials: 'same-origin',
      });
      if (!response.ok) {
        setError(response.status === 409
          ? t('Tamu memiliki riwayat reservasi. Data tidak diubah dan perlu ditinjau sesuai kebijakan retensi.', 'This guest has reservation history. No data was changed; review the retention policy before proceeding.')
          : t('Data tamu belum dapat dianonimkan.', 'Guest details could not be anonymized.'));
        return;
      }
      setNotice(t('Nama dan kontak tamu berhasil dianonimkan.', 'Guest name and contact details were anonymized.'));
      setRevision(value => value + 1);
    } catch {
      setError(t('Layanan tamu tidak dapat diakses.', 'Guest service is unavailable.'));
    } finally {
      setBusy(false);
    }
  }

  const form = (newGuest: boolean) => <form className="grid gap-3" onSubmit={save}>
    <label className="grid gap-1">{t('Nama lengkap', 'Full name')}<input className={field} name="fullName" maxLength={120} defaultValue={newGuest ? '' : guest?.fullName} required disabled={busy} /></label>
    <label className="grid gap-1">Email<input className={field} name="email" type="email" maxLength={254} defaultValue={newGuest ? '' : guest?.email ?? ''} disabled={busy} /></label>
    <label className="grid gap-1">{t('Nomor telepon', 'Phone number')}<input className={field} name="phone" type="tel" maxLength={32} defaultValue={newGuest ? '' : guest?.phone ?? ''} disabled={busy} /></label>
    <div className="flex flex-wrap gap-2">
      <button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy}>{busy ? t('Menyimpan…', 'Saving…') : t('Simpan', 'Save')}</button>
      <button className={button} type="button" disabled={busy} onClick={() => { setCreating(false); setEditing(false); setError(''); }}>{t('Batal', 'Cancel')}</button>
    </div>
  </form>;

  return <section className="staff-page staff-page-guests">
    <div className="staff-page-pane staff-guest-directory space-y-3">
      <div className="staff-pane-heading"><p className="staff-eyebrow">{t('DIREKTORI TAMU', 'GUEST DIRECTORY')}</p><h2>{t('Cari tamu', 'Find a guest')}</h2><p>{t('Pilih nama untuk melihat kontak dan riwayat reservasi.', 'Select a guest to review contact details and reservation history.')}</p></div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label className="grid flex-1 gap-1">{t('Cari awalan nama', 'Search name prefix')}<input className={field} value={search} maxLength={120} onChange={event => { setPage(1); setSearch(event.target.value); }} /></label>
        <button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy} onClick={() => { setCreating(true); setEditing(false); setGuest(null); setError(''); }}>{t('Tambah tamu', 'Add guest')} <span aria-hidden="true">+</span></button>
      </div>
      {loading && <p role="status">{t('Memuat tamu…', 'Loading guests…')}</p>}
      {!loading && rows.length === 0 && <div className="staff-empty-state staff-empty-compact" role="status"><span className="staff-empty-icon" aria-hidden="true">01</span><div><h3>{t('Belum ada tamu yang cocok', 'No matching guests')}</h3><p>{t('Data tamu baru akan muncul setelah dicatat.', 'Guest records will appear here once added.')}</p></div></div>}
      {!loading && rows.length > 0 && <ul className="divide-y divide-velora-border">
        {rows.map(row => <li key={row.id} className="py-2">
          <button className="min-h-11 w-full rounded-lg px-2 text-left hover:bg-velora-surface-raised" aria-pressed={selectedId === row.id} onClick={() => setSelectedId(row.id)}>
            <strong>{row.fullName}</strong><span className="block text-sm text-velora-muted">{new Intl.DateTimeFormat(english ? 'en-ID' : 'id-ID', { dateStyle: 'medium' }).format(new Date(row.updatedAt))}</span>
          </button>
        </li>)}
      </ul>}
      {pages > 1 && <div className="flex items-center gap-2"><button className={button} disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>{t('Sebelumnya', 'Previous')}</button><span>{page} / {pages}</span><button className={button} disabled={page >= pages || loading} onClick={() => setPage(value => value + 1)}>{t('Berikutnya', 'Next')}</button></div>}
    </div>
    <div className="staff-page-pane staff-guest-detail space-y-4">
      <div className="staff-pane-heading"><p className="staff-eyebrow">{t('RINGKASAN PROFIL', 'PROFILE OVERVIEW')}</p><h2>{creating ? t('Tamu baru', 'New guest') : editing ? t('Edit tamu', 'Edit guest') : guest?.fullName ?? t('Detail tamu', 'Guest details')}</h2><p>{creating ? t('Catat informasi kontak tamu.', 'Record the guest’s contact details.') : editing ? t('Perbarui informasi kontak yang tercatat.', 'Update the recorded contact information.') : t('Informasi kontak dan riwayat reservasi.', 'Contact information and reservation history.')}</p></div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {creating ? <><h2 className="font-heading text-xl">{t('Tambah data tamu', 'Add guest details')}</h2>{form(true)}</> : editing ? <><h2 className="font-heading text-xl">{t('Edit data tamu', 'Edit guest details')}</h2>{form(false)}</> : detailLoading ? <p role="status">{t('Memuat detail…', 'Loading details…')}</p> : guest ? <>
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-heading text-xl">{guest.fullName}</h2><p>{guest.email || t('Email tidak dicatat', 'No email recorded')} · {guest.phone || t('Telepon tidak dicatat', 'No phone recorded')}</p></div><div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => { setEditing(true); setCreating(false); setError(''); }}>{t('Edit', 'Edit')}</button>{isAdmin && <button className={button} disabled={busy} onClick={() => void anonymize()}>{t('Anonimkan', 'Anonymize')}</button>}</div></div>
        <section><h3 className="font-semibold">{t('Riwayat reservasi terbaru', 'Recent reservation history')}</h3>{guest.reservationByGuest.length ? <ul className="mt-2 divide-y divide-velora-border">{guest.reservationByGuest.map(item => <li className="flex flex-wrap justify-between gap-2 py-2" key={item.id}><span>{item.bookingCode} · {item.status.replaceAll('_', ' ')}</span><span>{item.checkInDate} – {item.checkOutDate}</span></li>)}</ul> : <p className="mt-2 text-sm text-velora-muted">{t('Belum ada riwayat reservasi.', 'No reservation history.')}</p>}</section>
      </> : <p>{t('Pilih tamu untuk melihat detail.', 'Select a guest to view details.')}</p>}
    </div>
  </section>;
}
