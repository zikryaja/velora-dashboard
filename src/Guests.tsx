import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type GuestRow = { id: string; fullName: string; email: string | null; phone: string | null; updatedAt: string };
type Guest = GuestRow & { reservationByGuest: {
  id: string; bookingCode: string; status: string; checkInDate: string; checkOutDate: string;
}[] };
type DialogState = { kind: 'create' } | { kind: 'detail' | 'edit' | 'delete'; row: GuestRow };
type Translate = (id: string, en: string) => string;
const field = 'min-h-11 w-full rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

function GuestDialog({ title, onClose, busy, children, t }: {
  title: string; onClose: () => void; busy: boolean; children: ReactNode; t: Translate;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="staff-guest-dialog" aria-labelledby="guest-dialog-title"
    onCancel={event => { if (busy) event.preventDefault(); }} onClose={onClose}>
    <div className="staff-guest-dialog-heading">
      <h2 id="guest-dialog-title">{title}</h2>
      <button type="button" className="staff-guest-close" aria-label={t('Tutup', 'Close')} disabled={busy}
        onClick={() => ref.current?.close()}>×</button>
    </div>
    {children}
  </dialog>;
}

function GuestHistory({ id, t }: { id: string; t: Translate }) {
  const [guest, setGuest] = useState<Guest | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setGuest(null);
    setFailed(false);
    void fetch('/api/v1/guests/' + encodeURIComponent(id), { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setGuest(result.data);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, revision]);
  if (failed) return <p role="alert">{t('Detail tamu gagal dimuat.', 'Could not load guest details.')} {' '}
    <button type="button" className={button} onClick={() => setRevision(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>;
  if (!guest) return <p role="status">{t('Memuat detail…', 'Loading details…')}</p>;
  return <div className="staff-guest-history">
    <p><strong>{guest.fullName}</strong></p>
    <p>{guest.email || t('Email tidak dicatat', 'No email recorded')}</p>
    <p>{guest.phone || t('Telepon tidak dicatat', 'No phone recorded')}</p>
    <h3>{t('Riwayat reservasi terbaru', 'Recent reservation history')}</h3>
    {guest.reservationByGuest.length ? <ul>{guest.reservationByGuest.map(item => <li key={item.id}>
      <strong>{item.bookingCode}</strong><span>{item.status.replaceAll('_', ' ')}</span>
      <span>{item.checkInDate} – {item.checkOutDate}</span>
    </li>)}</ul> : <p>{t('Belum ada riwayat reservasi.', 'No reservation history.')}</p>}
  </div>;
}

export function Guests({ english, isAdmin }: { english: boolean; isAdmin: boolean }) {
  const t: Translate = (id, en) => english ? en : id;
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<GuestRow[]>([]);
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const dateFormat = new Intl.DateTimeFormat(english ? 'en-GB' : 'id-ID', { dateStyle: 'medium' });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setListError('');
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ page: String(page), limit: '25' });
      if (search.trim()) query.set('search', search.trim());
      void fetch('/api/v1/guests?' + query, { credentials: 'same-origin', signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error();
          const result = await response.json();
          if (controller.signal.aborted) return;
          setRows(result.data);
          setPages(Math.max(1, result.meta.totalPages));
          setTotal(result.meta.total);
          if (page > Math.max(1, result.meta.totalPages)) setPage(Math.max(1, result.meta.totalPages));
        })
        .catch(() => { if (!controller.signal.aborted) setListError(t('Daftar tamu gagal dimuat.', 'Could not load guests.')); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [page, search, revision, english]);

  function open(next: DialogState) {
    setActionError('');
    setNotice('');
    setDialog(next);
  }
  function close() {
    if (busy) return;
    setDialog(null);
    setActionError('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || (dialog.kind !== 'create' && dialog.kind !== 'edit') || busy) return;
    const fields = new FormData(event.currentTarget);
    const body = {
      fullName: String(fields.get('fullName') ?? '').trim(),
      email: String(fields.get('email') ?? '').trim() || null,
      phone: String(fields.get('phone') ?? '').trim() || null,
      ...(dialog.kind === 'edit' ? { updatedAt: dialog.row.updatedAt } : {}),
    };
    const editing = dialog.kind === 'edit';
    setBusy(true);
    setActionError('');
    try {
      const response = await fetch('/api/v1/guests' + (editing ? '/' + encodeURIComponent(dialog.row.id) : ''), {
        method: editing ? 'PATCH' : 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!response.ok) {
        if (response.status === 409) setRevision(value => value + 1);
        setActionError(response.status === 409
          ? t('Data berubah di sesi lain. Tutup formulir dan buka kembali untuk memuat data terbaru.', 'This record changed in another session. Close and reopen it to load the latest data.')
          : t('Data belum tersimpan. Periksa nama, email, dan nomor telepon.', 'Could not save. Check the name, email, and phone number.'));
        return;
      }
      if (!editing) { setSearch(''); setPage(1); }
      setDialog(null);
      setNotice(editing ? t('Data tamu berhasil diperbarui.', 'Guest updated.') : t('Tamu berhasil ditambahkan.', 'Guest added.'));
      setRevision(value => value + 1);
    } catch {
      setActionError(t('Layanan tamu tidak dapat diakses.', 'Guest service is unavailable.'));
    } finally { setBusy(false); }
  }

  async function remove(row: GuestRow) {
    if (!isAdmin || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const response = await fetch('/api/v1/guests/' + encodeURIComponent(row.id), {
        method: 'DELETE', credentials: 'same-origin',
      });
      if (!response.ok) {
        setActionError(response.status === 409
          ? t('Data tidak dihapus karena tamu memiliki riwayat reservasi.', 'This guest has reservation history and cannot be removed.')
          : t('Data tamu belum dapat dihapus.', 'Could not remove guest data.'));
        return;
      }
      setDialog(null);
      setNotice(t('Nama dan kontak tamu berhasil dianonimkan.', 'Guest name and contact details were anonymized.'));
      setRevision(value => value + 1);
    } catch {
      setActionError(t('Layanan tamu tidak dapat diakses.', 'Guest service is unavailable.'));
    } finally { setBusy(false); }
  }

  const formRow = dialog?.kind === 'edit' ? dialog.row : null;
  const dialogTitle = dialog?.kind === 'create' ? t('Tambah tamu', 'Add guest')
    : dialog?.kind === 'edit' ? t('Edit tamu', 'Edit guest')
    : dialog?.kind === 'delete' ? t('Hapus data tamu', 'Remove guest data')
    : t('Detail tamu', 'Guest details');

  return <section className="staff-page">
    <div className="staff-page-pane staff-guest-table-panel">
      <div className="staff-guest-toolbar">
        <div className="staff-pane-heading"><h2>{t('Direktori tamu', 'Guest directory')}</h2>
          <p>{t('Cari dan kelola data tamu dalam tabel.', 'Search and manage guest records in the table.')}</p></div>
        <button type="button" className="staff-action-primary" onClick={() => open({ kind: 'create' })}>{t('Tambah tamu', 'Add guest')} <span aria-hidden="true">+</span></button>
      </div>
      <div className="staff-guest-filter">
        <label className="grid gap-1">{t('Cari awalan nama', 'Search name prefix')}
          <input className={field} value={search} maxLength={120} placeholder={t('Masukkan nama tamu', 'Enter guest name')}
            onChange={event => { setPage(1); setSearch(event.target.value); }} />
        </label>
        {!loading && !listError && <span>{t('Total', 'Total')} {total} {t('tamu', 'guests')}</span>}
      </div>
      {loading && <p role="status">{t('Memuat tamu…', 'Loading guests…')}</p>}
      {listError && <p role="alert">{listError} {' '}<button className={button} onClick={() => setRevision(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
      {notice && <p className="staff-guest-notice" role="status">{notice}</p>}
      {!loading && !listError && rows.length === 0 && <p className="staff-guest-empty" role="status">{t('Belum ada tamu yang cocok.', 'No matching guests.')}</p>}
      {!loading && !listError && rows.length > 0 && <div className="staff-guest-table-scroll" role="region"
        aria-label={t('Tabel tamu', 'Guest table')} tabIndex={0}>
        <table className="staff-guest-table">
          <thead><tr><th scope="col">{t('Nama tamu', 'Guest name')}</th><th scope="col">Email</th>
            <th scope="col">{t('Telepon', 'Phone')}</th><th scope="col">{t('Terakhir diubah', 'Last updated')}</th>
            <th scope="col">{t('Aksi', 'Actions')}</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id}>
            <th scope="row"><button className="staff-guest-name" type="button" onClick={() => open({ kind: 'detail', row })}
              aria-label={t('Lihat detail ', 'View details for ') + row.fullName}>{row.fullName}</button></th>
            <td>{row.email || '—'}</td><td>{row.phone || '—'}</td><td>{dateFormat.format(new Date(row.updatedAt))}</td>
            <td><div className="staff-guest-actions">
              <button className="staff-guest-action" type="button" onClick={() => open({ kind: 'edit', row })}
                aria-label={t('Edit ', 'Edit ') + row.fullName}>{t('Edit', 'Edit')}</button>
              {isAdmin && <button className="staff-guest-action staff-guest-delete" type="button" onClick={() => open({ kind: 'delete', row })}
                aria-label={t('Hapus ', 'Remove ') + row.fullName}>{t('Hapus', 'Delete')}</button>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {pages > 1 && <nav className="staff-guest-pagination" aria-label={t('Halaman tamu', 'Guest pages')}>
        <button className={button} disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>{t('Sebelumnya', 'Previous')}</button>
        <span>{page} / {pages}</span>
        <button className={button} disabled={page >= pages || loading} onClick={() => setPage(value => value + 1)}>{t('Berikutnya', 'Next')}</button>
      </nav>}
    </div>
    {dialog && <GuestDialog key={dialog.kind + (dialog.kind === 'create' ? '' : dialog.row.id)}
      title={dialogTitle} onClose={close} busy={busy} t={t}>
      {(dialog.kind === 'create' || dialog.kind === 'edit') && <form className="staff-guest-form" onSubmit={save}>
        <label>{t('Nama lengkap', 'Full name')}<input className={field} name="fullName" maxLength={120} defaultValue={formRow?.fullName ?? ''} required disabled={busy} /></label>
        <label>Email<input className={field} name="email" type="email" maxLength={254} defaultValue={formRow?.email ?? ''} disabled={busy} /></label>
        <label>{t('Nomor telepon', 'Phone number')}<input className={field} name="phone" type="tel" maxLength={32} defaultValue={formRow?.phone ?? ''} disabled={busy} /></label>
        {actionError && <p role="alert">{actionError}</p>}
        <div className="staff-guest-dialog-actions">
          <button type="button" className={button} disabled={busy} onClick={close}>{t('Batal', 'Cancel')}</button>
          <button className="staff-action-primary" disabled={busy}>{busy ? t('Menyimpan…', 'Saving…') : t('Simpan', 'Save')}</button>
        </div>
      </form>}
      {dialog.kind === 'detail' && <GuestHistory id={dialog.row.id} t={t} />}
      {dialog.kind === 'delete' && <div className="staff-guest-form">
        <p>{t('Nama dan kontak', 'The name and contact details of')} <strong>{dialog.row.fullName}</strong> {t('akan dianonimkan. Tindakan ini hanya tersedia jika belum ada riwayat reservasi.', 'will be anonymized. This is available only when there is no reservation history.')}</p>
        {actionError && <p role="alert">{actionError}</p>}
        <div className="staff-guest-dialog-actions">
          <button type="button" className={button} disabled={busy} onClick={close}>{t('Batal', 'Cancel')}</button>
          <button type="button" className="staff-guest-confirm-delete" disabled={busy} onClick={() => void remove(dialog.row)}>
            {busy ? t('Menghapus…', 'Removing…') : t('Hapus data', 'Remove data')}</button>
        </div>
      </div>}
    </GuestDialog>}
  </section>;
}
