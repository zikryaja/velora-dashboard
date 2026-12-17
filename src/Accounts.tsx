import { useEffect, useRef, useState, type FormEvent } from 'react';

const roles = ['ADMIN', 'MANAGER', 'RECEPTIONIST'] as const;
type Role = typeof roles[number];
type Account = { id: string; displayName: string; username: string; email: string; role: Role; active: boolean };
type PasswordRequest = { account: Account; createdAt: string };
const control = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3 disabled:opacity-50';

export function Accounts({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [rows, setRows] = useState<Account[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<Account | null>(null);
  const [resetTarget, setResetTarget] = useState<Account | null>(null);
  const [requests, setRequests] = useState<PasswordRequest[]>([]);
  const [requestState, setRequestState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const resetForm = useRef<HTMLFormElement>(null);
  const roleLabel = (role: Role) => role === 'RECEPTIONIST' ? t('Resepsionis', 'Receptionist') : role === 'ADMIN' ? 'Admin' : 'Manager';

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    async function load() {
      try {
        const response = await fetch(`/api/v1/users?page=${page}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
        setRows(result.data);
        setPages(result.meta.totalPages);
        setState('ready');
      } catch {
        if (!controller.signal.aborted) setState('failed');
      }
    }
    void load();
    return () => controller.abort();
  }, [page, revision]);

  useEffect(() => {
    const controller = new AbortController();
    setRequestState('loading');
    void fetch('/api/v1/users/password-requests', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) { setRequests(result.data); setRequestState('ready'); }
      }).catch(() => { if (!controller.signal.aborted) setRequestState('failed'); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (resetTarget) resetForm.current?.querySelector('input')?.focus();
  }, [resetTarget]);

  async function save(method: string, id?: string, data?: object) {
    if (busy) return false;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/v1/users' + (id ? '/' + id.split('/').map(encodeURIComponent).join('/') : ''), {
        method, ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}),
      });
      if (!response.ok) {
        setMessage(response.status === 409
          ? t('Konflik akun. Periksa email, username, atau admin aktif terakhir.', 'Account conflict. Check the email, username, or last active admin.')
          : t('Perubahan akun gagal disimpan.', 'Could not save account changes.'));
        return false;
      }
      setTarget(null);
      setResetTarget(null);
      setRevision(value => value + 1);
      return true;
    } catch {
      setMessage(t('API akun tidak dapat diakses.', 'The account API is unavailable.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await save('POST', undefined, Object.fromEntries(new FormData(form)))) form.reset();
  }

  return (
    <section className="staff-page staff-page-accounts">
      <div className="staff-page-pane staff-password-requests">
        <div className="staff-pane-heading">
          <h2>{t('Permintaan reset kata sandi', 'Password reset requests')}</h2>
          <p>{t('Verifikasi identitas staf sebelum mengatur kata sandi sementara.', 'Verify the staff member’s identity before setting a temporary password.')}</p>
        </div>
        {requestState === 'loading' && <p role="status">{t('Memuat permintaan…', 'Loading requests…')}</p>}
        {requestState === 'failed' && <p role="alert">{t('Permintaan gagal dimuat.', 'Could not load requests.')} <button className={control} onClick={() => setRevision(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
        {requestState === 'ready' && !requests.length && <p role="status">{t('Tidak ada permintaan reset yang menunggu.', 'No pending reset requests.')}</p>}
        {requestState === 'ready' && requests.length > 0 && <ul className="staff-account-list divide-y divide-velora-border">
          {requests.map(({ account, createdAt }) => <li key={account.id} className="staff-account-row flex flex-wrap items-center justify-between gap-2 py-3">
            <div><strong>{account.displayName}</strong><p className="text-sm">{account.username} · {new Intl.DateTimeFormat(english ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(createdAt))}</p></div>
            <button type="button" className={control} disabled={busy} onClick={() => { setResetTarget(account); setTarget(null); }}>{t('Reset kata sandi', 'Reset password')}</button>
          </li>)}
        </ul>}
        <button type="button" className={control} disabled={requestState === 'loading'} onClick={() => setRevision(value => value + 1)}>{t('Perbarui daftar', 'Refresh requests')}</button>
      </div>
      <div className="staff-page-pane staff-account-create">
        <div className="staff-pane-heading">
          <p className="staff-eyebrow">{t('AKSES STAF', 'STAFF ACCESS')}</p>
          <h2>{t('Tambah akun staf', 'Add staff account')}</h2>
          <p>{t('Buat akun dan pilih peran yang sesuai dengan pekerjaan staf.', 'Create an account and assign the role that matches the staff member’s work.')}</p>
        </div>
        <form onSubmit={add} className="staff-account-form grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">{t('Nama lengkap', 'Full name')}<input className={control} name="displayName" maxLength={120} required /></label>
        <label className="grid gap-1">Username<input className={control} name="username" minLength={3} maxLength={64} required /></label>
        <label className="grid gap-1">Email<input className={control} name="email" type="email" maxLength={254} required /></label>
        <label className="grid gap-1">{t('Kata sandi', 'Password')}<input className={control} name="password" autoComplete="new-password" type="password" minLength={8} maxLength={128} required /></label>
        <label className="grid gap-1">Role<select className={control} name="role" defaultValue="RECEPTIONIST">{roles.map(role => <option key={role} value={role}>{roleLabel(role)}</option>)}</select></label>
        <button className={control + ' self-end bg-velora-gold text-[#151515]'} disabled={busy}>{t('Tambah akun', 'Add account')}</button>
        </form>
        {message && <p role="alert">{message}</p>}
        {resetTarget && <form ref={resetForm} key={resetTarget.id} className="staff-inline-confirmation space-y-2" onSubmit={event => {
          event.preventDefault();
          const password = new FormData(event.currentTarget).get('password');
          void save('POST', resetTarget.id + '/reset-password', { password });
        }}>
          <h3>{t('Atur kata sandi sementara', 'Set a temporary password')}</h3>
          <label className="grid gap-1">{t('Kata sandi untuk', 'Password for')} {resetTarget.username}
            <input className={control} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
          </label>
          <p>{t('Sesi lama akan dicabut. Staf harus mengganti kata sandi saat masuk.', 'Existing sessions will be revoked. Staff must change their password after signing in.')}</p>
          <button className={control + ' bg-velora-gold text-[#151515]'} disabled={busy}>{t('Konfirmasi reset', 'Confirm reset')}</button>{' '}
          <button className={control} disabled={busy} type="button" onClick={() => setResetTarget(null)}>{t('Batal', 'Cancel')}</button>
        </form>}
        {target && <div className="staff-inline-confirmation" role="group" aria-label={t('Konfirmasi penonaktifan', 'Confirm deactivation')}>
          <h3>{t('Nonaktifkan akun', 'Deactivate account')}</h3>
          <p>{t('Nonaktifkan akses untuk', 'Deactivate access for')} {target.username}?</p>
          <button className={control + ' bg-velora-gold text-[#151515]'} disabled={busy} onClick={() => void save('DELETE', target.id)}>{t('Ya, nonaktifkan', 'Deactivate')}</button>{' '}
          <button className={control} disabled={busy} onClick={() => setTarget(null)}>{t('Batal', 'Cancel')}</button>
        </div>}
      </div>

      <div className="staff-page-pane staff-account-directory">
        <div className="staff-pane-heading">
          <p className="staff-eyebrow">{t('DIREKTORI', 'DIRECTORY')}</p>
          <h2>{t('Akun terdaftar', 'Staff directory')}</h2>
          <p>{t('Perbarui peran, nonaktifkan akun, atau atur ulang sandi staf.', 'Update roles, deactivate accounts, or reset a staff password.')}</p>
        </div>
        {state === 'loading' && <p role="status">{t('Memuat akun…', 'Loading accounts…')}</p>}
        {state === 'failed' && <p role="alert">{t('Daftar akun gagal dimuat.', 'Could not load accounts.')} <button className={control} onClick={() => setRevision(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
        {state === 'ready' && rows.length === 0 && <div className="staff-empty-state" role="status"><span className="staff-empty-icon" aria-hidden="true">01</span><div><h3>{t('Belum ada akun staf', 'No staff accounts yet')}</h3><p>{t('Akun yang dibuat akan tercatat di sini.', 'New staff accounts will appear here.')}</p></div></div>}
        {state === 'ready' && rows.length > 0 && <ul className="staff-account-list divide-y divide-velora-border">
        {rows.map(row => <li key={row.id} className="staff-account-row flex flex-wrap items-center justify-between gap-2 py-3">
          <div><strong>{row.displayName}</strong><p className="break-all text-sm">{row.username} · {row.email}</p></div>
          <form key={row.role} className="flex flex-wrap gap-2" onSubmit={async event => {
            event.preventDefault();
            const form = event.currentTarget;
            if (await save('PATCH', row.id, { role: new FormData(form).get('role') }) && !form.isConnected) return;
            form.reset();
          }}>
            <select className={control} name="role" defaultValue={row.role} aria-label={`Role ${row.username}`} disabled={!row.active || busy}>
              {roles.map(role => <option key={role} value={role}>{roleLabel(role)}</option>)}
            </select>
            {row.active ? <>
              <button className={control} disabled={busy}>{t('Simpan role', 'Save role')}</button>
              <button type="button" className={control} disabled={busy} onClick={() => setTarget(row)}>{t('Nonaktifkan', 'Deactivate')}</button>
              <button type="button" className={control} disabled={busy} onClick={() => { setResetTarget(row); setTarget(null); }}>{t('Reset kata sandi', 'Reset password')}</button>
            </> : <span>{t('Nonaktif', 'Inactive')}</span>}
          </form>
        </li>)}
      </ul>}
      {pages > 1 && <div className="flex items-center gap-2">
        <button className={control} disabled={page <= 1 || busy || state === 'loading'} onClick={() => setPage(page - 1)}>{t('Sebelumnya', 'Previous')}</button>
        <span>{page} / {pages}</span>
        <button className={control} disabled={page >= pages || busy || state === 'loading'} onClick={() => setPage(page + 1)}>{t('Berikutnya', 'Next')}</button>
      </div>}
      </div>
    </section>
  );
}
