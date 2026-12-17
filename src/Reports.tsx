import { useEffect, useState, type FormEvent } from 'react';

type ReportKind = 'daily' | 'revenue' | 'occupancy' | 'bookings' | 'room-performance';
type Row = Record<string, string | number | null>;
type Report = { data: Row[]; meta: { start: string; end: string; currency?: string; timezone?: string; totals?: Row } };
const field = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';
const hotelToday = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

const reportLabels: Record<ReportKind, [string, string]> = {
  daily: ['Operasional harian', 'Daily operations'], revenue: ['Pendapatan', 'Revenue'],
  occupancy: ['Okupansi', 'Occupancy'], bookings: ['Reservasi', 'Bookings'],
  'room-performance': ['Performa kamar', 'Room performance'],
};
const columns: Record<Exclude<ReportKind, 'room-performance'>, [string, string, string][]> = {
  daily: [['date', 'Tanggal', 'Date'], ['bookingsCreated', 'Booking baru', 'New bookings'], ['checkIns', 'Check-in', 'Check-ins'], ['checkOuts', 'Check-out', 'Check-outs'], ['soldNights', 'Malam terjual', 'Sold nights'], ['occupancy', 'Okupansi', 'Occupancy'], ['receipts', 'Kas bersih', 'Net receipts']],
  revenue: [['date', 'Tanggal', 'Date'], ['earned', 'Pendapatan kamar', 'Room revenue'], ['receipts', 'Kas bersih', 'Net receipts']],
  occupancy: [['date', 'Tanggal', 'Date'], ['sellableNights', 'Malam tersedia', 'Sellable nights'], ['soldNights', 'Malam terjual', 'Sold nights'], ['occupancy', 'Okupansi', 'Occupancy']],
  bookings: [['date', 'Tanggal', 'Date'], ['bookingsCreated', 'Booking baru', 'New bookings'], ['guestsBooked', 'Tamu', 'Guests'], ['cancellations', 'Batal', 'Cancelled'], ['noShows', 'No-show', 'No-shows']],
};

function DownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
  </svg>;
}

export function Reports({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const today = hotelToday();
  const [kind, setKind] = useState<ReportKind>('daily');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [applied, setApplied] = useState({ start: today, end: today });
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const locale = english ? 'en-ID' : 'id-ID';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams(applied);
    void fetch(`/api/v1/reports/${kind}?${query}`, { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setReport(result);
      })
      .catch(() => { if (!controller.signal.aborted) setError(t('Laporan gagal dimuat. Periksa rentang tanggal dan coba lagi.', 'Could not load the report. Check the date range and retry.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, applied, retry, english]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (start > end) {
      setError(t('Tanggal awal harus sebelum atau sama dengan tanggal akhir.', 'Start date must be before or equal to end date.'));
      return;
    }
    setApplied({ start, end });
  }

  function value(row: Row, key: string) {
    const raw = row[key];
    if (raw === null || raw === undefined) return '—';
    if (key === 'date') return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${raw}T00:00:00Z`));
    if (key === 'occupancy') return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(raw))}%`;
    if (['earned', 'receipts', 'adr', 'revPar'].includes(key)) return new Intl.NumberFormat(locale, {
      style: 'currency', currency: report?.meta.currency ?? 'IDR', maximumFractionDigits: 0,
    }).format(Number(raw));
    return new Intl.NumberFormat(locale).format(Number(raw));
  }

  function exportHref(format: 'pdf' | 'xlsx') {
    const query = new URLSearchParams({ report: kind, format, locale: english ? 'en' : 'id', ...applied });
    return `/api/v1/reports/export?${query}`;
  }

  const reportColumns: [string, string, string][] = kind === 'room-performance'
    ? [['name', 'Tipe kamar', 'Room type'], ['sellableNights', 'Malam tersedia', 'Sellable nights'], ['soldNights', 'Malam terjual', 'Sold nights'], ['earned', 'Pendapatan', 'Revenue'], ['adr', 'ADR', 'ADR'], ['revPar', 'RevPAR', 'RevPAR']]
    : columns[kind].map(([key, id, en]) => [key, id, en]);
  const exportable = kind !== 'room-performance';

  return <section className="staff-page staff-page-reports" aria-labelledby="reports-title">
    <div className="staff-report-header">
      <div><h2 id="reports-title" className="font-heading text-xl">{t('Laporan operasional', 'Operational reports')}</h2>
        {report?.meta && <p className="text-sm text-velora-muted">{report.meta.start} – {report.meta.end}{report.meta.timezone ? ` · ${report.meta.timezone}` : ''}</p>}</div>
      {exportable && <div className="staff-report-exports" role="group" aria-label={t('Unduh laporan', 'Download report')}>
        <a className="staff-report-export" href={exportHref('pdf')} download><DownloadIcon />{t('Unduh PDF', 'Download PDF')}</a>
        <a className="staff-report-export" href={exportHref('xlsx')} download><DownloadIcon />{t('Unduh Excel', 'Download Excel')}</a>
      </div>}
    </div>
    <form className="flex flex-wrap items-end gap-3" onSubmit={apply}>
      <label className="grid gap-1">{t('Jenis laporan', 'Report type')}<select className={field} value={kind} onChange={event => setKind(event.target.value as ReportKind)}>
        {(Object.keys(reportLabels) as ReportKind[]).map(value => <option key={value} value={value}>{t(...reportLabels[value])}</option>)}
      </select></label>
      <label className="grid gap-1">{t('Dari', 'From')}<input className={field} type="date" value={start} onChange={event => setStart(event.target.value)} required /></label>
      <label className="grid gap-1">{t('Sampai', 'To')}<input className={field} type="date" value={end} onChange={event => setEnd(event.target.value)} required /></label>
      <button className={button + ' bg-velora-gold text-[#151515]'} disabled={loading}>{t('Tampilkan', 'Apply')}</button>
    </form>
    {loading && <p role="status">{t('Memuat laporan…', 'Loading report…')}</p>}
    {error && <p role="alert">{error} <button className="underline" onClick={() => setRetry(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
    {!loading && report && <>
      {report.meta.totals && <div className="staff-report-totals">{reportColumns.filter(([key]) => key !== 'date').map(([key, id, en]) => <article className="staff-report-total" key={key}><h3>{t(id, en)}</h3><p>{value(report.meta.totals!, key)}</p></article>)}</div>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm"><thead><tr>{reportColumns.map(([key, id, en]) => <th className="p-2" key={key}>{t(id, en)}</th>)}</tr></thead>
          <tbody>{report.data.map((row, index) => <tr className="border-t border-velora-border" key={String(row.date ?? row.id ?? index)}>{reportColumns.map(([key]) => <td className="p-2" key={key}>{key === 'name' ? (english ? row.nameEn : row.nameId) : value(row, key)}</td>)}</tr>)}
            {report.data.length === 0 && <tr><td className="p-3" colSpan={reportColumns.length}>{t('Belum ada data pada rentang ini.', 'No data for this period.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>}
  </section>;
}
