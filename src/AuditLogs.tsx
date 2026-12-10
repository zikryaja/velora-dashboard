import { useEffect, useState, type FormEvent } from 'react';

type AuditRow = {
  id: string; actorId: string | null; action: string; entityType: string; entityId: string | null;
  result: string; occurredAt: string; requestId: string;
};
const field = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:opacity-50';

export function AuditLogs({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [filters, setFilters] = useState({ start: '', end: '', action: '', entityType: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const query = new URLSearchParams({ page: String(page), limit: '25' });
    for (const [key, value] of Object.entries(applied)) if (value) query.set(key, value);
    void fetch(`/api/v1/audit-logs?${query}`, { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
        setRows(result.data);
        setPages(Math.max(1, result.meta.totalPages));
      })
      .catch(() => { if (!controller.signal.aborted) setError(t('Audit log gagal dimuat.', 'Could not load the audit log.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [applied, page, reload, english]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.start && filters.end && filters.start > filters.end) {
      setError(t('Tanggal awal harus sebelum atau sama dengan tanggal akhir.', 'Start date must be on or before end date.'));
      return;
    }
    setPage(1); setApplied(filters);
  }

  return <section className="staff-page staff-page-audit">
    <div className="staff-pane-heading"><p className="staff-eyebrow">{t('RIWAYAT SISTEM', 'SYSTEM HISTORY')}</p><h2>{t('Jejak aktivitas', 'Activity trail')}</h2><p>{t('Gunakan filter untuk menelusuri perubahan yang tercatat.', 'Use the filters to find recorded changes.')}</p></div>
    <form className="staff-filter-bar grid gap-3 sm:grid-cols-2 xl:grid-cols-5" onSubmit={apply}>
      <label className="grid gap-1">{t('Dari', 'From')}<input className={field} type="date" value={filters.start} onChange={event => setFilters(value => ({ ...value, start: event.target.value }))} /></label>
      <label className="grid gap-1">{t('Sampai', 'To')}<input className={field} type="date" value={filters.end} onChange={event => setFilters(value => ({ ...value, end: event.target.value }))} /></label>
      <label className="grid gap-1">{t('Aksi', 'Action')}<input className={field} maxLength={64} value={filters.action} onChange={event => setFilters(value => ({ ...value, action: event.target.value }))} /></label>
      <label className="grid gap-1">{t('Jenis entitas', 'Entity type')}<input className={field} maxLength={64} value={filters.entityType} onChange={event => setFilters(value => ({ ...value, entityType: event.target.value }))} /></label>
      <button className={button + ' self-end bg-velora-gold text-[#151515]'}>{t('Terapkan filter', 'Apply filters')}</button>
    </form>
    {error && <p role="alert">{error} <button className="underline" onClick={() => setReload(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
    {loading && <p role="status">{t('Memuat aktivitas…', 'Loading activity…')}</p>}
    {!loading && !error && rows.length === 0 && <div className="staff-empty-state staff-empty-compact" role="status"><span className="staff-empty-icon" aria-hidden="true">↳</span><div><h3>{t('Tidak ada aktivitas untuk filter ini', 'No activity matches these filters')}</h3><p>{t('Coba rentang waktu atau filter yang lebih luas.', 'Try a wider date range or broader filters.')}</p></div></div>}
    {!loading && rows.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[52rem] text-left text-sm">
      <thead><tr className="border-b border-velora-border text-velora-muted"><th className="p-2">{t('Waktu (Jakarta)', 'Time (Jakarta)')}</th><th className="p-2">{t('Aksi', 'Action')}</th><th className="p-2">{t('Aktor', 'Actor')}</th><th className="p-2">{t('Entitas', 'Entity')}</th><th className="p-2">{t('Hasil', 'Result')}</th><th className="p-2">Request ID</th></tr></thead>
      <tbody>{rows.map(row => <tr className="border-b border-velora-border align-top" key={row.id}>
        <td className="p-2"><time dateTime={row.occurredAt}>{new Intl.DateTimeFormat(english ? 'en-ID' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(row.occurredAt))}</time></td>
        <td className="p-2">{row.action}</td><td className="p-2 font-mono text-xs">{row.actorId ?? '—'}</td>
        <td className="p-2">{row.entityType}<span className="block font-mono text-xs text-velora-muted">{row.entityId ?? '—'}</span></td>
        <td className="p-2">{row.result}</td><td className="p-2 font-mono text-xs">{row.requestId}</td>
      </tr>)}</tbody>
    </table></div>}
    {pages > 1 && <div className="flex items-center gap-2"><button className={button} disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>{t('Sebelumnya', 'Previous')}</button><span>{page} / {pages}</span><button className={button} disabled={page >= pages || loading} onClick={() => setPage(value => value + 1)}>{t('Berikutnya', 'Next')}</button></div>}
  </section>;
}
