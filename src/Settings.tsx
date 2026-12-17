import { useEffect, useState, type FormEvent } from 'react';

type Profile = { name: string; slug: string; timezone: string; currency: string };
type Policy = {
  checkInTime: string; checkOutTime: string; holdMinutes: number; maxStayNights: number;
  cancelCutoffHours: number; minDepositPercent: number; policyVersion: number; onlinePaymentEnabled: boolean;
};
const input = 'staff-settings-input';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

export function Settings({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setProfile(null);
    setPolicy(null);
    void Promise.all([
      fetch('/api/v1/hotel/profile', { credentials: 'same-origin', signal: controller.signal }),
      fetch('/api/v1/hotel/settings', { credentials: 'same-origin', signal: controller.signal }),
    ]).then(async ([profileResponse, policyResponse]) => {
      if (!profileResponse.ok || !policyResponse.ok) throw new Error();
      const [profileResult, policyResult] = await Promise.all([profileResponse.json(), policyResponse.json()]);
      if (controller.signal.aborted) return;
      setProfile(profileResult.data);
      setName(profileResult.data.name);
      setPolicy(policyResult.data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(t('Profil atau kebijakan hotel gagal dimuat.', 'Could not load hotel profile or policy.'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload, english]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !profile) return;
    setBusy('profile'); setError(''); setNotice('');
    try {
      const response = await fetch('/api/v1/hotel/profile', {
        method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      setProfile({ ...profile, ...result.data });
      setName(result.data.name);
      setNotice(t('Nama hotel berhasil diperbarui.', 'Hotel name updated.'));
    } catch {
      setError(t('Nama hotel gagal disimpan.', 'Could not save hotel name.'));
    } finally { setBusy(''); }
  }

  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !policy) return;
    const form = new FormData(event.currentTarget);
    const body = {
      policyVersion: policy.policyVersion,
      checkInTime: String(form.get('checkInTime')),
      checkOutTime: String(form.get('checkOutTime')),
      holdMinutes: Number(form.get('holdMinutes')),
      maxStayNights: Number(form.get('maxStayNights')),
      cancelCutoffHours: Number(form.get('cancelCutoffHours')),
      minDepositPercent: Number(form.get('minDepositPercent')),
    };
    setBusy('policy'); setError(''); setNotice('');
    try {
      const response = await fetch('/api/v1/hotel/settings', {
        method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        if (response.status === 409) {
          setNotice(t('Kebijakan berubah di sesi lain. Memuat versi terbaru sebelum diedit lagi.', 'Policy changed in another session. Reloading the latest version before another edit.'));
          setReload(value => value + 1);
        }
        throw new Error(response.status === 409 ? 'conflict' : 'save');
      }
      const result = await response.json();
      setPolicy(result.data);
      setNotice(t('Kebijakan operasional berhasil disimpan.', 'Operating policy saved.'));
    } catch (reason) {
      if (!(reason instanceof Error && reason.message === 'conflict')) {
        setError(t('Kebijakan gagal disimpan. Periksa kembali nilainya.', 'Could not save policy. Check the values and retry.'));
      }
    } finally { setBusy(''); }
  }

  if (loading) return <p role="status">{t('Memuat pengaturan…', 'Loading settings…')}</p>;
  if (!profile || !policy) return <section className="staff-card space-y-3"><p role="alert">{error}</p><button className={button} onClick={() => setReload(value => value + 1)}>{t('Muat ulang', 'Reload')}</button></section>;

  return <section className="staff-page staff-page-settings">
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <form className="staff-page-pane staff-settings-profile" onSubmit={saveProfile}>
      <div className="staff-settings-heading"><h2>{t('Profil hotel', 'Hotel profile')}</h2><p>{t('Identitas hotel pada sistem Velora.', 'Hotel identity in the Velora system.')}</p></div>
      <dl className="staff-settings-meta">
        {[[t('Kode hotel', 'Hotel code'), profile.slug], [t('Zona waktu', 'Time zone'), profile.timezone], [t('Mata uang', 'Currency'), profile.currency]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="staff-settings-profile-fields">
        <label className="staff-settings-field">{t('Nama hotel', 'Hotel name')}<input className={input} maxLength={120} required value={name} onChange={event => setName(event.target.value)} /></label>
        <button className="staff-action-primary staff-settings-save" disabled={Boolean(busy) || !name.trim() || name.trim() === profile.name}>{busy === 'profile' ? t('Menyimpan…', 'Saving…') : t('Simpan profil', 'Save profile')}</button>
      </div>
    </form>
    <form className="staff-page-pane staff-settings-policy" key={policy.policyVersion} onSubmit={savePolicy}>
      <div className="staff-settings-heading"><h2>{t('Kebijakan operasional', 'Operating policy')}</h2><p>{t('Atur waktu menginap dan ketentuan reservasi.', 'Set stay times and reservation terms.')}</p></div>
      <div className="staff-settings-policy-fields">
        <label className="staff-settings-field">{t('Waktu check-in', 'Check-in time')}<input className={input} name="checkInTime" type="time" defaultValue={policy.checkInTime} required /></label>
        <label className="staff-settings-field">{t('Waktu check-out', 'Check-out time')}<input className={input} name="checkOutTime" type="time" defaultValue={policy.checkOutTime} required /></label>
        <label className="staff-settings-field">{t('Masa berlaku hold (menit)', 'Hold duration (minutes)')}<input className={input} name="holdMinutes" type="number" min="1" max="10080" defaultValue={policy.holdMinutes} required /></label>
        <label className="staff-settings-field">{t('Masa inap maksimum (malam)', 'Maximum stay (nights)')}<input className={input} name="maxStayNights" type="number" min="1" max="365" defaultValue={policy.maxStayNights} required /></label>
        <label className="staff-settings-field">{t('Batas pembatalan (jam)', 'Cancellation cutoff (hours)')}<input className={input} name="cancelCutoffHours" type="number" min="0" max="720" defaultValue={policy.cancelCutoffHours} required /></label>
        <label className="staff-settings-field">{t('Minimum deposit (%)', 'Minimum deposit (%)')}<input className={input} name="minDepositPercent" type="number" min="1" max="100" defaultValue={policy.minDepositPercent} required /></label>
      </div>
      <p className="staff-settings-payment-note" data-warning={policy.onlinePaymentEnabled}>{policy.onlinePaymentEnabled
        ? t('Peringatan: konfigurasi online payment aktif. Checkout online tetap dinonaktifkan pada UI demo.', 'Warning: online payment is enabled in configuration. Online checkout remains disabled in the demo UI.')
        : t('Pembayaran online: nonaktif. Integrasi gateway belum diaktifkan.', 'Online payments: disabled. The payment gateway is not enabled.')}</p>
      <div className="staff-settings-footer"><span>{t('Versi kebijakan', 'Policy version')} {policy.policyVersion} · {t('Perubahan dicatat di audit log.', 'Changes are recorded in the audit log.')}</span>
        <button className="staff-action-primary staff-settings-save" disabled={Boolean(busy)}>{busy === 'policy' ? t('Menyimpan…', 'Saving…') : t('Simpan kebijakan', 'Save policy')}</button></div>
    </form>
  </section>;
}
