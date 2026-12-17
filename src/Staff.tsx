import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { RoomMaster } from './RoomMaster';
import { Accounts } from './Accounts';
import { WalkInBooking } from './WalkInBooking';
import { Reservations } from './Reservations';
import { Reports } from './Reports';
import { Guests } from './Guests';
import { Settings } from './Settings';
import { AuditLogs } from './AuditLogs';
import { Facilities } from './Facilities';

type Props = { english: boolean; preferences: ReactNode };
const roles = {
  ADMIN: { route: '/admin/dashboard', id: 'Dashboard Admin', en: 'Admin Dashboard', endpoint: 'admin' },
  MANAGER: { route: '/manager/dashboard', id: 'Dashboard Manager', en: 'Manager Dashboard', endpoint: 'manager' },
  RECEPTIONIST: { route: '/reception/dashboard', id: 'Dashboard Resepsionis', en: 'Front Desk Dashboard', endpoint: 'reception' },
} as const;
type StaffUser = { displayName: string; role: keyof typeof roles; mustChangePassword: boolean };
type StaffView = 'dashboard' | 'rooms' | 'accounts' | 'booking' | 'reservations' | 'reports' | 'guests' | 'settings' | 'audit' | 'facilities';
const pageCopy: Record<StaffView, { titleId: string; titleEn: string; descriptionId: string; descriptionEn: string; groupId: string; groupEn: string }> = {
  dashboard: { titleId: '', titleEn: '', descriptionId: 'Ringkasan operasional hotel untuk periode yang dipilih.', descriptionEn: 'Hotel operations overview for the selected period.', groupId: 'OPERASIONAL', groupEn: 'OPERATIONS' },
  reservations: { titleId: 'Booking', titleEn: 'Bookings', descriptionId: 'Cari reservasi dan tindak lanjuti status serta pembayarannya.', descriptionEn: 'Find reservations and review their status and payments.', groupId: 'OPERASIONAL', groupEn: 'OPERATIONS' },
  guests: { titleId: 'Tamu', titleEn: 'Guests', descriptionId: 'Kelola informasi tamu dengan riwayat yang tercatat.', descriptionEn: 'Manage guest records and their recorded history.', groupId: 'OPERASIONAL', groupEn: 'OPERATIONS' },
  reports: { titleId: 'Laporan', titleEn: 'Reports', descriptionId: 'Tinjau ringkasan operasional berdasarkan periode.', descriptionEn: 'Review hotel operations for a selected period.', groupId: 'OPERASIONAL', groupEn: 'OPERATIONS' },
  rooms: { titleId: 'Master Kamar', titleEn: 'Room inventory', descriptionId: 'Atur tipe kamar, unit, status, dan foto kamar.', descriptionEn: 'Manage room types, units, status, and room photos.', groupId: 'OPERASIONAL', groupEn: 'OPERATIONS' },
  booking: { titleId: 'Booking baru', titleEn: 'New booking', descriptionId: 'Buat reservasi walk-in dari ketersediaan terkini.', descriptionEn: 'Create a walk-in reservation from current availability.', groupId: 'OPERASIONAL', groupEn: 'OPERATIONS' },
  accounts: { titleId: 'Pengguna', titleEn: 'Accounts', descriptionId: 'Tambah akun staf dan atur akses sesuai perannya.', descriptionEn: 'Add staff accounts and assign their role-based access.', groupId: 'PENGELOLAAN', groupEn: 'MANAGEMENT' },
  facilities: { titleId: 'Fasilitas', titleEn: 'Facilities', descriptionId: 'Kelola informasi fasilitas untuk calon tamu.', descriptionEn: 'Manage facility information for prospective guests.', groupId: 'PENGELOLAAN', groupEn: 'MANAGEMENT' },
  settings: { titleId: 'Pengaturan', titleEn: 'Settings', descriptionId: 'Kelola profil hotel dan kebijakan operasional.', descriptionEn: 'Manage hotel profile and operating policies.', groupId: 'PENGELOLAAN', groupEn: 'MANAGEMENT' },
  audit: { titleId: 'Audit log', titleEn: 'Audit log', descriptionId: 'Telusuri perubahan dan aktivitas yang tercatat.', descriptionEn: 'Review recorded changes and staff activity.', groupId: 'PENGELOLAAN', groupEn: 'MANAGEMENT' },
};
type DailySummary = {
  date: string; endDate: string; timezone: string; currency: string; bookingsCreated: number;
  activeRooms: number; guestsOnNewBookings: number; netPostedReceipts: string; occupancyPercent: number | null;
  scheduledArrivals: number; scheduledDepartures: number; actualCheckIns: number; actualCheckOuts: number;
  soldRoomNights: number; sellableRoomNights: number;
  arrivalBookings: { bookingCode: string; status: string; checkInDate: string; checkOutDate: string; guestCount: number }[];
  departureBookings: { bookingCode: string; status: string; checkInDate: string; checkOutDate: string; guestCount: number }[];
  recentActivity: { type: string; occurredAt: string; bookingCode: string }[];
};

type ReportRow = Record<string, string | number | null>;

function DashboardMetrics({ english, role, onNavigate }: {
  english: boolean; role: StaffUser['role']; onNavigate: (view: 'booking' | 'reservations') => void;
}) {
  const [data, setData] = useState<DailySummary | null>(null);
  const [date, setDate] = useState('');
  const [month, setMonth] = useState('');
  const [monthly, setMonthly] = useState(false);
  const [trend, setTrend] = useState<ReportRow[]>([]);
  const [trendLoading, setTrendLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [trendFailed, setTrendFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const t = (id: string, en: string) => english ? en : id;

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setTrend([]);
    setTrendLoading(role !== 'RECEPTIONIST');
    setFailed(false);
    setTrendFailed(false);
    async function load() {
      let summary: DailySummary;
      try {
        const query = new URLSearchParams();
        if (monthly && month) query.set('month', month);
        if (!monthly && date) query.set('date', date);
        const response = await fetch('/api/v1/dashboard/summary?' + query, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
        summary = result.data;
        setData(summary);
      } catch {
        if (!controller.signal.aborted) {
          setFailed(true);
          setTrendLoading(false);
        }
        return;
      }
      if (role === 'RECEPTIONIST') return;
      try {
        const end = summary.endDate ?? summary.date;
        const query = new URLSearchParams({ start: summary.date, end });
        const reportResponse = await fetch(`/api/v1/reports/daily?${query}`, { signal: controller.signal });
        if (!reportResponse.ok) throw new Error();
        const report = await reportResponse.json();
        if (!controller.signal.aborted) {
          setTrend(report.data);
          setTrendLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setTrendFailed(true);
          setTrendLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [date, month, monthly, retry, role]);

  const locale = english ? 'en-ID' : 'id-ID';
  const number = new Intl.NumberFormat(locale);
  const money = (amount: string | number | null | undefined) => amount == null ? '—' : new Intl.NumberFormat(locale, {
    style: 'currency', currency: data?.currency ?? 'IDR', maximumFractionDigits: 0,
  }).format(Number(amount));
  const metrics: [string, string, string][] = role === 'ADMIN' ? [
    [t('Booking periode ini', 'Bookings this period'), 'bookings', data ? number.format(data.bookingsCreated) : '—'],
    [monthly ? t('Kamar aktif akhir bulan', 'Active rooms at month end') : t('Total kamar', 'Total rooms'), 'rooms', data ? number.format(data.activeRooms) : '—'],
    [t('Tamu periode ini', 'Guests this period'), 'guests', data ? number.format(data.guestsOnNewBookings) : '—'],
    [t('Kas bersih periode ini', 'Net receipts this period'), 'payments', money(data?.netPostedReceipts)],
  ] : role === 'MANAGER' ? [
    [t('Booking dibuat', 'Bookings created'), 'bookings', data ? number.format(data.bookingsCreated) : '—'],
    [t('Kedatangan terjadwal', 'Scheduled arrivals'), 'arrivals', data ? number.format(data.scheduledArrivals) : '—'],
    [t('Keberangkatan terjadwal', 'Scheduled departures'), 'departures', data ? number.format(data.scheduledDepartures) : '—'],
    [t('Kas bersih', 'Net receipts'), 'payments', money(data?.netPostedReceipts)],
    [t('Okupansi tercatat', 'Recorded occupancy'), 'occupancy', data?.occupancyPercent == null ? '—' : `${number.format(data.occupancyPercent)}%`],
  ] : [
    [t('Kedatangan', 'Arrivals'), 'arrivals', data ? number.format(data.scheduledArrivals) : '—'],
    [t('Keberangkatan', 'Departures'), 'departures', data ? number.format(data.scheduledDepartures) : '—'],
    [t('Check-in dilakukan', 'Check-ins completed'), 'checkIn', data ? number.format(data.actualCheckIns) : '—'],
    [t('Check-out dilakukan', 'Check-outs completed'), 'checkOut', data ? number.format(data.actualCheckOuts) : '—'],
  ];
  const chartValues = trend.map(row => Number(row.bookingsCreated ?? 0));
  const chartMax = Math.max(1, ...chartValues);
  const points = chartValues.map((value, index) => `${12 + (chartValues.length > 1 ? index * 576 / (chartValues.length - 1) : 288)},${144 - value / chartMax * 112}`).join(' ');
  const occupiedPercent = Math.max(0, Math.min(100, data?.occupancyPercent ?? 0));
  const circumference = 2 * Math.PI * 42;
  const activities = data?.recentActivity ?? [];
  const activityText = (type: string) => ({
    CREATED: t('Reservasi dibuat', 'Reservation created'), CHECKED_IN: t('Tamu check-in', 'Guest checked in'),
    CHECKED_OUT: t('Tamu check-out', 'Guest checked out'), CANCELLED: t('Reservasi dibatalkan', 'Reservation cancelled'),
    NO_SHOW: t('No-show dicatat', 'No-show recorded'), POST_MANUAL_PAYMENT: t('Pembayaran dicatat', 'Payment recorded'),
    VERIFY_PAYMENT: t('Transfer diverifikasi', 'Transfer verified'), REJECT_PAYMENT: t('Transfer ditolak', 'Transfer rejected'),
  }[type] ?? type.replaceAll('_', ' '));

  return <section className="staff-dashboard-content space-y-3" data-role={role.toLowerCase()} aria-label={t('Ringkasan operasional', 'Operations overview')}>
    <div className="staff-welcome"><div><p className="staff-welcome-kicker">VELORA · {t('MANAJEMEN HOTEL', 'HOTEL MANAGEMENT')}</p><h2>{t('Selamat datang di Velora', 'Welcome to Velora')}</h2><p>{t('Pantau reservasi, kamar, dan aktivitas hotel dalam satu tempat.', 'Review reservations, rooms, and hotel activity in one place.')}</p></div></div>
    <div className="staff-dashboard-toolbar"><div className="flex flex-wrap items-end gap-3">
      <label className="staff-date-filter">{t('Periode', 'Period')}
        <select className="min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3" value={monthly ? 'month' : 'date'} disabled={!data && !date && !month}
          onChange={event => {
            const byMonth = event.target.value === 'month';
            if (byMonth && !month) setMonth((date || data?.date || '').slice(0, 7));
            if (!byMonth && !date && data) setDate(data.date);
            setMonthly(byMonth);
          }}>
          <option value="date">{t('Per tanggal', 'By date')}</option>
          <option value="month">{t('Per bulan', 'By month')}</option>
        </select>
      </label>
      <label className="staff-date-filter">{monthly ? t('Bulan hotel', 'Hotel month') : t('Tanggal hotel', 'Hotel date')}
        <input className="min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3"
          type={monthly ? 'month' : 'date'} value={monthly ? month : date || data?.date || ''}
          onChange={event => { if (event.target.value) { if (monthly) setMonth(event.target.value); else setDate(event.target.value); } }} />
      </label>
      {data && <span className="text-sm">{data.timezone}</span>}
    </div>
    {role === 'ADMIN' && <div className="staff-dashboard-actions">
      <button className="staff-action-primary" onClick={() => onNavigate('booking')}>{t('Booking baru', 'New booking')}<span aria-hidden="true">↗</span></button>
      <button className="staff-action-secondary" onClick={() => onNavigate('reservations')}>{t('Kelola booking', 'Manage bookings')}</button>
    </div>}</div>
    {failed ? <p role="alert">{t('Ringkasan gagal dimuat.', 'Could not load the summary.')} <button className="min-h-11 underline" onClick={() => setRetry(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p> :
      !data && <p role="status">{t('Memuat ringkasan…', 'Loading summary…')}</p>}
    {data && <div className="staff-metrics">
      {metrics.map(([label, icon, value], index) => <article className={`staff-card staff-metric${role === 'ADMIN' && index === 3 ? ' staff-metric-featured' : ''}`} key={label}><span className="staff-metric-symbol" aria-hidden="true"><NavGlyph name={icon === 'payments' ? 'payments' : icon === 'rooms' ? 'rooms' : icon === 'guests' ? 'guests' : icon === 'occupancy' ? 'occupancy' : 'bookings'} /></span><div><h2>{label}</h2><p>{value}</p></div></article>)}
    </div>}
    {role === 'RECEPTIONIST' && <div className="flex flex-wrap gap-2">
      {([
        ['booking', t('Booking baru', 'New booking')], ['reservations', t('Daftar booking', 'Booking list')],
      ] as const).map(([target, label]) => <button className="staff-action-primary" key={target} onClick={() => onNavigate(target)}>{label}<span aria-hidden="true">↗</span></button>)}
    </div>}
      {role === 'RECEPTIONIST' ? <div className="staff-panels staff-frontdesk-panels">
      {([
        [t('Kedatangan terjadwal', 'Scheduled arrivals'), data?.arrivalBookings ?? []],
        [t('Keberangkatan terjadwal', 'Scheduled departures'), data?.departureBookings ?? []],
        ] as const).map(([title, bookings]) => <article className="staff-card staff-summary staff-frontdesk-list" key={title}><h2>{title}</h2>{bookings.length ? <div className="overflow-x-auto"><table className="staff-arrivals-table"><thead><tr><th>{t('Booking', 'Booking')}</th><th>{t('Tanggal', 'Dates')}</th><th>{t('Tamu', 'Guests')}</th><th>{t('Status', 'Status')}</th></tr></thead><tbody>{bookings.map(item => <tr key={item.bookingCode}><th scope="row">{item.bookingCode}</th><td>{item.checkInDate} – {item.checkOutDate}</td><td>{number.format(item.guestCount)}</td><td><span className="staff-status">{item.status.replaceAll('_', ' ')}</span></td></tr>)}</tbody></table></div> : <p className="staff-empty-inline">{t('Tidak ada data untuk periode ini.', 'No records for this period.')}</p>}</article>)}
    </div> : <div className="staff-panels">
      <article className="staff-card staff-summary staff-trend-chart"><div className="staff-panel-heading"><h2>{t('Tren booking', 'Booking trend')}</h2><span>{monthly ? t('Per bulan', 'By month') : t('Per tanggal', 'By date')}</span></div>
        {trendFailed && <p role="status">{t('Tren tidak dapat dimuat.', 'Trend unavailable.')}</p>}
        {!trendFailed && trendLoading && !failed && <p className="staff-empty-inline" role="status">{t('Memuat tren…', 'Loading trend…')}</p>}
        {!trendFailed && !trendLoading && !trend.length && !failed && <p className="staff-empty-inline" role="status">{t('Belum ada booking pada periode ini.', 'No bookings in this period yet.')}</p>}
        {trend.length > 0 && <><svg className="staff-trend-svg" viewBox="0 0 600 160" role="img" aria-label={t('Grafik booking per hari', 'Bookings by day chart')}><path className="staff-chart-grid" d="M12 33 H588 M12 70 H588 M12 107 H588 M12 145 H588" /><polyline points={points} fill="none" stroke="var(--velora-gold)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />{chartValues.map((value, index) => <circle key={index} cx={12 + (chartValues.length > 1 ? index * 576 / (chartValues.length - 1) : 288)} cy={144 - value / chartMax * 112} r="4" fill="var(--velora-gold)" />)}</svg><div className="staff-chart-range"><span>{trend[0]?.date}</span><span>{trend.at(-1)?.date}</span></div></>}
      </article>
      <article className="staff-card staff-summary"><h2>{t('Okupansi kamar', 'Room occupancy')}</h2>{data && data.occupancyPercent != null ? <div className="flex items-center gap-3"><svg className="h-28 w-28 shrink-0" viewBox="0 0 100 100" role="img" aria-label={`${number.format(data.occupancyPercent)}% ${t('okupansi tercatat', 'recorded occupancy')}`}><circle cx="50" cy="50" r="42" fill="none" stroke="var(--velora-border)" strokeWidth="10" /><circle cx="50" cy="50" r="42" fill="none" stroke="var(--velora-gold)" strokeWidth="10" strokeDasharray={`${circumference * occupiedPercent / 100} ${circumference}`} transform="rotate(-90 50 50)" /><text x="50" y="54" textAnchor="middle" fill="var(--velora-foreground)" fontSize="16" fontWeight="600">{number.format(data.occupancyPercent)}%</text></svg><p className="text-sm">{number.format(data.soldRoomNights)} / {number.format(data.sellableRoomNights)} {t('malam kamar tercatat terjual', 'room nights recorded as sold')}</p></div> : <p className="mt-3 text-sm text-velora-muted">{t('Belum ada malam kamar tercatat.', 'No room nights recorded.')}</p>}</article>
      <article className="staff-card staff-summary"><h2>{t('Kedatangan periode ini', 'Arrivals this period')}</h2>{data?.arrivalBookings.length ? <ul className="mt-3 space-y-2">{data.arrivalBookings.map(item => <li className="flex flex-wrap justify-between gap-2 border-t border-velora-border pt-2" key={item.bookingCode}><span>{item.bookingCode}</span><span>{item.status.replaceAll('_', ' ')}</span></li>)}</ul> : <p className="mt-3 text-sm text-velora-muted">{t('Tidak ada kedatangan terjadwal.', 'No scheduled arrivals.')}</p>}</article>
      <article className="staff-card staff-summary"><h2>{t('Aktivitas terbaru', 'Recent activity')}</h2>{activities.length ? <ul className="mt-3 space-y-2">{activities.map((item, index) => <li className="flex flex-wrap justify-between gap-2 border-t border-velora-border pt-2" key={`${item.bookingCode}-${item.type}-${index}`}><span>{activityText(item.type)} · {item.bookingCode}</span><time className="text-xs text-velora-muted" dateTime={item.occurredAt}>{new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: data?.timezone }).format(new Date(item.occurredAt))}</time></li>)}</ul> : <p className="mt-3 text-sm text-velora-muted">{t('Belum ada aktivitas pada periode ini.', 'No activity in this period.')}</p>}</article>
    </div>}
  </section>;
}

function api(path: string, body?: object) {
  return fetch(`/api/v1/${path}`, {
    credentials: 'same-origin',
    ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
}

function readUser(response: Response): Promise<StaffUser> {
  return response.json().then(result => {
    const user = result.data as StaffUser;
    if (!user || !Object.hasOwn(roles, user.role)) throw new Error('Unexpected role');
    return user;
  });
}

function StaffContactDialog({ english, identifier, onClose }: { english: boolean; identifier: string; onClose: () => void }) {
  const t = (id: string, en: string) => english ? en : id;
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed' | 'rate'>('idle');
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'sending') return;
    const value = String(new FormData(event.currentTarget).get('identifier') ?? '').trim();
    if (!value) return;
    setState('sending');
    try {
      const response = await api('auth/request-support', { identifier: value });
      setState(response.ok ? 'sent' : response.status === 429 ? 'rate' : 'failed');
    } catch { setState('failed'); }
  }

  return <dialog ref={dialog} className="staff-contact-dialog" aria-labelledby="staff-contact-title" onClose={onClose}>
    <div className="staff-contact-heading"><h2 id="staff-contact-title">{t('Hubungi admin', 'Contact admin')}</h2>
      <button type="button" className="staff-contact-close" aria-label={t('Tutup', 'Close')} onClick={() => dialog.current?.close()}>×</button>
    </div>
    {state === 'sent' ? <div role="status"><p>{t('Jika akun terdaftar, permintaan reset akan diteruskan kepada admin hotel yang tersedia.', 'If the account is registered, the reset request will be forwarded to an available hotel administrator.')}</p>
      <p>{t('Anda juga dapat menghubungi pengelola hotel secara langsung untuk verifikasi identitas.', 'You can also contact hotel management directly to verify your identity.')}</p>
      <button className="staff-submit" type="button" onClick={() => dialog.current?.close()}>{t('Selesai', 'Done')}</button></div> : <>
      <p>{t('Masukkan email atau username staf untuk meminta bantuan reset kata sandi.', 'Enter your staff email or username to request a password reset.')}</p>
      <form className="staff-fields" onSubmit={send}>
        <label>{t('Email atau username', 'Email or username')}<input name="identifier" defaultValue={identifier} autoComplete="username" maxLength={254} required autoFocus /></label>
        {(state === 'failed' || state === 'rate') && <p role="alert">{state === 'rate' ? t('Terlalu banyak permintaan. Coba lagi sebentar.', 'Too many requests. Try again shortly.') : t('Permintaan gagal dikirim. Coba lagi.', 'Could not send the request. Try again.')}</p>}
        <button className="staff-submit" disabled={state === 'sending'}>{state === 'sending' ? t('Mengirim…', 'Sending…') : t('Kirim permintaan', 'Send request')}</button>
      </form>
    </>}
  </dialog>;
}

function Brand() {
  return <div className="staff-brand">
    <svg className="staff-brand-mark" viewBox="0 0 48 56" aria-hidden="true">
      <path d="M4.5 5.5 23.5 49 42.5 5.5" fill="none" stroke="var(--velora-gold)" strokeWidth="3" strokeLinecap="square" />
      <path d="M12.5 6 23.5 31.5 34.8 6" fill="none" stroke="var(--velora-gold)" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
    <span className="staff-brand-copy"><span>Velora</span><small>HOTEL</small></span>
  </div>;
}

function NavGlyph({ name, className = 'staff-nav-icon' }: { name: string; className?: string }) {
  const shapes: Record<string, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    bookings: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    rooms: <><path d="M3 19v-9M3 15h18v4M21 19v-7a3 3 0 0 0-3-3h-5v6M3 12h10M7 12V9a2 2 0 0 0-2-2H3" /></>,
    guests: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>,
    reports: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
    newBooking: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18M12 13v5M9.5 15.5h5" /></>,
    accounts: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M18 8h4M20 6v4" /></>,
    facilities: <><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z" /></>,
    audit: <><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></>,
    payments: <><path d="M3 7h18v13H3zM3 11h18M7 16h4M7 4h10" /></>,
    arrivals: <><path d="M12 3v15m0 0-5-5m5 5 5-5M4 21h16" /></>,
    departures: <><path d="M12 21V6m0 0 5 5m-5-5-5 5M4 3h16" /></>,
    checkIn: <><path d="m4 12 5 5L20 6" /></>,
    checkOut: <><path d="M4 12h15m0 0-5-5m5 5-5 5M4 5v14" /></>,
    occupancy: <><path d="M12 3a9 9 0 1 0 9 9h-9zM15 3.5V9h5.5A9 9 0 0 0 15 3.5Z" /></>,
  };
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>;
}

const SidebarCollapsed = createContext(true);
const sidebarStorageKey = 'velora.staff.sidebar';

function NavItem({ icon, active, children, onClick }: { icon: string; active: boolean; children: string; onClick: () => void }) {
  const collapsed = useContext(SidebarCollapsed);
  const tooltipId = useId();
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!collapsed) setPosition(null);
  }, [collapsed]);

  useEffect(() => {
    if (!position) return;
    const dismiss = () => setPosition(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [position]);

  function showTooltip(element: HTMLButtonElement) {
    if (!collapsed) return;
    const rect = element.getBoundingClientRect();
    setPosition({ top: rect.top + rect.height / 2, left: rect.right + 12 });
  }

  return <>
    <button type="button" className={`staff-nav-item${active ? ' is-active' : ''}`} aria-label={children}
      aria-pressed={active} aria-describedby={collapsed && position ? tooltipId : undefined} onClick={onClick}
      onPointerEnter={event => { if (event.pointerType === 'mouse') showTooltip(event.currentTarget); }}
      onPointerLeave={() => setPosition(null)}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) showTooltip(event.currentTarget); }}
      onBlur={() => setPosition(null)}>
      <NavGlyph name={icon} /><span aria-hidden="true">{children}</span>
    </button>
    {collapsed && position && createPortal(<span className="staff-sidebar-tooltip" role="tooltip" id={tooltipId}
      style={{ top: position.top, left: position.left }}>{children}</span>, document.body)}
  </>;
}

export function Staff({ english, preferences }: Props) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'invalid' | 'rate' | 'unavailable' | null>(null);
  const [visible, setVisible] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactIdentifier, setContactIdentifier] = useState('');
  const [view, setView] = useState<StaffView>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem(sidebarStorageKey) !== 'expanded'; }
    catch { return true; }
  });
  function toggleSidebar() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try { localStorage.setItem(sidebarStorageKey, next ? 'collapsed' : 'expanded'); }
    catch { /* The sidebar still works when storage is unavailable. */ }
  }
  const t = (id: string, en: string) => english ? en : id;
  const errors = {
    invalid: t('Email, username, atau kata sandi salah.', 'Invalid email, username, or password.'),
    rate: t('Terlalu banyak percobaan. Coba lagi sebentar.', 'Too many attempts. Try again shortly.'),
    unavailable: t('Layanan akun tidak dapat diakses. Coba lagi.', 'The account service is unavailable. Try again.'),
  };

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        let response = await api('auth/me');
        if (response.status === 401) {
          const rotation = await api('auth/refresh', {});
          if (rotation.ok) response = await api('auth/me');
          else if (rotation.status !== 401) throw new Error('Refresh unavailable');
        }
        if (!active) return;
        if (response.status === 401) window.history.replaceState(null, '', '/login');
        else if (response.ok) {
          const account = await readUser(response);
          if (active) {
            window.history.replaceState(null, '', roles[account.role].route);
            setUser(account);
          }
        } else throw new Error('Session unavailable');
      } catch {
        if (active) setError('unavailable');
      } finally {
        if (active) setChecking(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const response = await api('auth/login', {
        identifier: data.get('identifier'), password: data.get('password'), rememberMe: data.has('rememberMe'),
      });
      if (!response.ok) {
        setError(response.status === 401 ? 'invalid' : response.status === 429 ? 'rate' : 'unavailable');
        return;
      }
      const account = await readUser(response);
      window.history.replaceState(null, '', roles[account.role].route);
      setUser(account);
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      if (!(await api('auth/logout', {})).ok) throw new Error('Sign-out unavailable');
      setUser(null);
      setView('dashboard');
      setVisible(false);
      window.history.replaceState(null, '', '/login');
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const response = await api('auth/change-password', {
        currentPassword: form.get('currentPassword'), newPassword: form.get('newPassword'),
      });
      if (!response.ok) {
        setError(response.status === 401 ? 'invalid' : response.status === 429 ? 'rate' : 'unavailable');
        return;
      }
      setUser(null);
      setView('dashboard');
      window.history.replaceState(null, '', '/login');
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <main className="p-6" role="status">{t('Memeriksa sesi…', 'Checking session…')}</main>;

  if (user?.mustChangePassword) return (
    <main className="staff-workspace mx-auto max-w-lg">
      <Brand />
      <div className="staff-preferences">{preferences}</div>
      <section className="staff-card">
        <h1 className="font-heading text-2xl">{t('Ganti kata sandi sementara', 'Change temporary password')}</h1>
        <p>{t('Setelah berhasil, masuk kembali dengan kata sandi baru.', 'After saving, sign in again with your new password.')}</p>
        <form className="staff-fields" onSubmit={changePassword}>
          <label>{t('Kata sandi saat ini', 'Current password')}<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} /></label>
          <label>{t('Kata sandi baru, minimal 8 karakter', 'New password, at least 8 characters')}<input name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
          {error && <p role="alert">{errors[error]}</p>}
          <button className="staff-submit" disabled={busy}>{t('Simpan kata sandi', 'Save password')}</button>
        </form>
        <button className="min-h-11" onClick={signOut} disabled={busy}>{t('Keluar', 'Sign out')}</button>
      </section>
    </main>
  );

  if (!user) {
    return (
      <main className="staff-login">
        <section className="staff-photo">
          <Brand />
          <div className="staff-intro">
            <p className="staff-kicker">{t('SELAMAT DATANG DI VELORA', 'WELCOME TO VELORA')}</p>
            <h1>Stay in Comfort,<br /><em>Live in Luxury.</em></h1>
            <p>{t('Sistem manajemen hotel modern untuk pengelolaan yang lebih efisien, aman, dan terintegrasi.', 'Modern hotel management for efficient, secure, connected operations.')}</p>
          </div>
        </section>
        <section className="staff-login-panel">
          <div className="staff-preferences">{preferences}</div>
          <div className="staff-login-box">
            <Brand />
            <h2>{t('Masuk ke Akun Anda', 'Sign in to your account')}</h2>
            <p>{t('Kelola operasional hotel dengan mudah dan terintegrasi.', 'Manage your hotel operations in one place.')}</p>
            <form className="staff-fields" onSubmit={signIn}>
              <label><span className="staff-field-label">{t('Email atau Username', 'Email or username')}</span><span className="staff-input-shell"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg><input name="identifier" placeholder={t('Email atau Username', 'Email or username')} autoComplete="username" required maxLength={254} /></span></label>
              <label><span className="staff-field-label">{t('Kata sandi', 'Password')}</span><span className="staff-password"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg><input name="password" placeholder={t('Kata sandi', 'Password')} type={visible ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} /><button type="button" aria-label={visible ? t('Sembunyikan kata sandi', 'Hide password') : t('Tampilkan kata sandi', 'Show password')} aria-pressed={visible} onClick={() => setVisible(!visible)}><svg viewBox="0 0 24 24" aria-hidden="true">{visible ? <><path d="M3 3 21 21" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.2 9.5 7-.4 1.2-1.3 2.6-2.6 3.8" /><path d="M6.2 6.2C4.2 7.5 3 9.5 2.5 12c1 2.8 4.5 7 9.5 7 1 0 2-.2 2.9-.5" /></> : <><path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></>}</svg></button></span></label>
              <div className="staff-login-options"><label className="staff-remember"><input name="rememberMe" type="checkbox" />{t('Ingat saya', 'Remember me')}</label><p>{t('Lupa kata sandi?', 'Forgot password?')} <button type="button" aria-haspopup="dialog" onClick={event => {
                setContactIdentifier(event.currentTarget.form ? String(new FormData(event.currentTarget.form).get('identifier') ?? '') : '');
                setContactOpen(true);
              }}>{t('Hubungi admin', 'Contact admin')}</button></p></div>
              <button className="staff-submit" disabled={busy}>{busy ? t('Memproses…', 'Signing in…') : t('Masuk →', 'Sign in →')}</button>
              {error && <p role="alert">{errors[error]}</p>}
            </form>
            {contactOpen && <StaffContactDialog english={english} identifier={contactIdentifier} onClose={() => setContactOpen(false)} />}
            <div className="staff-login-divider"><span>{t('atau', 'or')}</span></div>
            <a className="staff-return" href={import.meta.env.VITE_PUBLIC_SITE_URL || 'http://localhost:5174'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" /><path d="M9 21v-7h6v7M7 10h.01M12 10h.01M17 10h.01" /></svg>{t('Kembali ke Website', 'Back to website')}</a>
          </div>
          <small>© 2026 Velora Hotel</small>
        </section>
      </main>
    );
  }

  const page = pageCopy[view];
  const title = view === 'dashboard' ? t(roles[user.role].id, roles[user.role].en) : t(page.titleId, page.titleEn);
  const roleTitle = user.role === 'ADMIN' ? t('Administrator', 'Administrator') : user.role === 'MANAGER' ? t('Manager', 'Manager') : t('Resepsionis', 'Receptionist');
  const initials = user.displayName.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase()).join('') || 'V';

  return (
    <div className="staff-dashboard" data-view={view} data-role={user.role.toLowerCase()} data-sidebar={sidebarCollapsed ? 'collapsed' : 'expanded'}>
      <aside className="staff-sidebar" aria-label={t('Sidebar Velora', 'Velora sidebar')}>
        <Brand />
        <button className="staff-sidebar-toggle" type="button" onClick={toggleSidebar} aria-expanded={!sidebarCollapsed}
          aria-controls="staff-sidebar-navigation" aria-label={sidebarCollapsed ? t('Perluas sidebar', 'Expand sidebar') : t('Tutup sidebar', 'Collapse sidebar')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
        </button>
        <SidebarCollapsed.Provider value={sidebarCollapsed}>
        <nav className="staff-nav" id="staff-sidebar-navigation" aria-label={t('Menu staf', 'Staff menu')}>
          <div className="staff-nav-group">
            <span className="staff-nav-label">{t('MENU UTAMA', 'MAIN MENU')}</span>
            <NavItem icon="dashboard" active={view === 'dashboard'} onClick={() => setView('dashboard')}>Dashboard</NavItem>
            {!user.mustChangePassword && <NavItem icon="bookings" active={view === 'reservations'} onClick={() => setView('reservations')}>{t('Booking', 'Bookings')}</NavItem>}
            {(user.role === 'ADMIN' || user.role === 'RECEPTIONIST') && !user.mustChangePassword && <NavItem icon="guests" active={view === 'guests'} onClick={() => setView('guests')}>{t('Tamu', 'Guests')}</NavItem>}
            {(user.role === 'ADMIN' || user.role === 'MANAGER') && !user.mustChangePassword && <NavItem icon="reports" active={view === 'reports'} onClick={() => setView('reports')}>{t('Laporan', 'Reports')}</NavItem>}
            {!user.mustChangePassword && <NavItem icon="rooms" active={view === 'rooms'} onClick={() => setView('rooms')}>{t('Master Kamar', 'Room inventory')}</NavItem>}
            {(user.role === 'ADMIN' || user.role === 'RECEPTIONIST') && !user.mustChangePassword && <NavItem icon="newBooking" active={view === 'booking'} onClick={() => setView('booking')}>{t('Booking baru', 'New booking')}</NavItem>}
          </div>
          {user.role === 'ADMIN' && !user.mustChangePassword && <div className="staff-nav-group">
            <span className="staff-nav-label">{t('PENGELOLAAN', 'MANAGEMENT')}</span>
            <NavItem icon="accounts" active={view === 'accounts'} onClick={() => setView('accounts')}>{t('Pengguna', 'Accounts')}</NavItem>
            <NavItem icon="facilities" active={view === 'facilities'} onClick={() => setView('facilities')}>{t('Fasilitas', 'Facilities')}</NavItem>
            <NavItem icon="settings" active={view === 'settings'} onClick={() => setView('settings')}>{t('Pengaturan', 'Settings')}</NavItem>
            <NavItem icon="audit" active={view === 'audit'} onClick={() => setView('audit')}>{t('Audit log', 'Audit log')}</NavItem>
          </div>}
        </nav>
        </SidebarCollapsed.Provider>
        <div className="staff-sidebar-photo" aria-hidden="true"><span>Velora<br /><em>Hotel Management</em></span></div>
      </aside>
      <main className="staff-workspace">
        <header className="staff-header">
          <div className="staff-page-intro">
            <p className="staff-breadcrumb"><span>Velora</span><span aria-hidden="true">/</span>{t(page.groupId, page.groupEn)}</p>
            <h1>{title}</h1>
            <p className="staff-page-description">{t(page.descriptionId, page.descriptionEn)}</p>
          </div>
          <div className="staff-header-actions">
            <div className="staff-preferences">{preferences}</div>
            <div className="staff-user-chip"><span className="staff-user-avatar" aria-hidden="true">{initials}</span><span className="staff-user-copy"><strong>{user.displayName}</strong><small>{roleTitle}</small></span></div>
            <button className="staff-signout" onClick={signOut} disabled={busy}>{t('Keluar', 'Sign out')}</button>
          </div>
        </header>
        {error && <p role="alert">{errors[error]}</p>}
        {view === 'facilities' && user.role === 'ADMIN' && !user.mustChangePassword ?
          <Facilities english={english} /> : view === 'settings' && user.role === 'ADMIN' && !user.mustChangePassword ?
          <Settings english={english} /> : view === 'audit' && user.role === 'ADMIN' && !user.mustChangePassword ?
          <AuditLogs english={english} /> : view === 'guests' && (user.role === 'ADMIN' || user.role === 'RECEPTIONIST') && !user.mustChangePassword ?
          <Guests english={english} isAdmin={user.role === 'ADMIN'} /> : view === 'reports' && (user.role === 'ADMIN' || user.role === 'MANAGER') && !user.mustChangePassword ?
          <Reports english={english} /> : view === 'reservations' && !user.mustChangePassword ?
          <Reservations english={english} role={user.role} /> : view === 'booking' && (user.role === 'ADMIN' || user.role === 'RECEPTIONIST') && !user.mustChangePassword ?
          <WalkInBooking english={english} /> : view === 'accounts' && user.role === 'ADMIN' && !user.mustChangePassword ?
          <Accounts english={english} /> : view === 'rooms' && !user.mustChangePassword ?
          <RoomMaster english={english} canEdit={user.role === 'ADMIN'} canCompleteCleaning={user.role === 'ADMIN' || user.role === 'RECEPTIONIST'} /> : <>
        <DashboardMetrics english={english} role={user.role} onNavigate={setView} />
        </>}
      </main>
    </div>
  );
}
