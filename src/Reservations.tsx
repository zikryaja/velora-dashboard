import { useEffect, useRef, useState, type FormEvent } from 'react';

type BookingRow = {
  id: string; bookingCode: string; status: string; source: string;
  checkInDate: string; checkOutDate: string; total: string; guestCount: number;
};
type Assignment = {
  id: string; roomId: string; roomTypeId: string; guestCount: number; rateSnapshot: string;
  room: { number: string; physicalStatus: string };
};
type BookingDetail = BookingRow & {
  version: number; balance: string; currency: string; invoiceId: string | null;
  guest?: { fullName: string; email: string; phone: string } | null;
  assignments?: Assignment[];
};
type Payment = {
  id: string; amount: string; currency: string; method: string;
  status: string; kind: string; postedAt: string | null;
};

const field = 'min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:cursor-not-allowed disabled:opacity-50';
const hotelToday = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export function Reservations({ english, role }: { english: boolean; role: 'ADMIN' | 'MANAGER' | 'RECEPTIONIST' }) {
  const t = (id: string, en: string) => english ? en : id;
  const canEdit = role === 'ADMIN' || role === 'RECEPTIONIST';
  const [date, setDate] = useState(hotelToday);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [rows, setRows] = useState<BookingRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [transferReceived, setTransferReceived] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'TRANSFER'>('CASH');
  const [guestVerified, setGuestVerified] = useState(false);
  const [settlementConfirmed, setSettlementConfirmed] = useState(false);
  const paymentAttempt = useRef<{ key: string; body: object } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: '25' });
    if (date) query.set('date', date);
    if (status) query.set('status', status);
    if (search.trim()) query.set('search', search.trim());
    void fetch(`/api/v1/reservations?${query}`, { credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
        setRows(result.data);
        setPages(Math.max(1, result.meta.totalPages));
        setSelectedId(current => current && result.data.some((item: BookingRow) => item.id === current)
          ? current : result.data[0]?.id ?? '');
      })
      .catch(() => { if (!controller.signal.aborted) setError(t('Daftar reservasi gagal dimuat.', 'Could not load reservations.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [date, status, search, page, revision, english]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setPayments([]);
      return;
    }
    const controller = new AbortController();
    setDetailLoading(true);
    void Promise.all([
      fetch(`/api/v1/reservations/${encodeURIComponent(selectedId)}`, { credentials: 'same-origin', signal: controller.signal }),
      fetch(`/api/v1/payments?reservationId=${encodeURIComponent(selectedId)}&limit=100`, { credentials: 'same-origin', signal: controller.signal }),
    ]).then(async ([bookingResponse, paymentResponse]) => {
      if (!bookingResponse.ok || !paymentResponse.ok) throw new Error();
      const [bookingResult, paymentResult] = await Promise.all([bookingResponse.json(), paymentResponse.json()]);
      if (!controller.signal.aborted) {
        setDetail(bookingResult.data);
        setPayments(paymentResult.data);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError(t('Detail reservasi gagal dimuat. Muat ulang dan pilih reservasi lagi.', 'Could not load reservation details. Refresh and select the reservation again.'));
    }).finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [selectedId, revision, english]);

  useEffect(() => {
    paymentAttempt.current = null;
    setActionError('');
    setPaymentMethod('CASH');
    setTransferReceived(false);
  }, [selectedId]);

  const amount = (value: string) => new Intl.NumberFormat(english ? 'en-ID' : 'id-ID', {
    style: 'currency', currency: detail?.currency ?? 'IDR', maximumFractionDigits: 0,
  }).format(Number(value));

  function refresh(message = '') {
    setNotice(message);
    setError('');
    setActionError('');
    setRevision(value => value + 1);
  }

  async function mutate(path: string, body: object, message: string, key?: string): Promise<'success' | 'rejected' | 'unknown'> {
    if (busy) return 'rejected';
    setBusy(true);
    setError('');
    setActionError('');
    setNotice('');
    try {
      const response = await fetch(`/api/v1/${path}`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = response.status === 409 ? await response.json().catch(() => null) : null;
        if (failure?.code === 'OUTSIDE_CHECK_IN_WINDOW') {
          setActionError(t(
            `Check-in hanya dapat dilakukan pada ${failure.checkInDate} mulai pukul ${failure.checkInTime} waktu hotel.`,
            `Check-in is only available on ${failure.checkInDate} from ${failure.checkInTime} hotel time.`,
          ));
          return 'rejected';
        }
        setActionError(response.status === 409
          ? t('Data berubah atau aturan operasional belum terpenuhi. Detail akan dimuat ulang.', 'Data changed or an operational rule was not met. Details will be refreshed.')
          : response.status === 403
            ? t('Aksi ini tidak diizinkan untuk akun ini.', 'This action is not allowed for this account.')
            : t('Perubahan gagal disimpan. Periksa isian dan coba lagi.', 'Could not save the change. Check the fields and retry.'));
        if (response.status === 409) setRevision(value => value + 1);
        return 'rejected';
      }
      refresh(message);
      return 'success';
    } catch {
      setActionError(t('Status permintaan belum dapat dipastikan. Muat ulang detail sebelum mengulang aksi.', 'Request status could not be confirmed. Refresh the details before retrying.'));
      setRevision(value => value + 1);
      return 'unknown';
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || busy) return;
    if (!paymentAttempt.current) {
      const form = new FormData(event.currentTarget);
      const method = paymentMethod;
      const paymentBody = {
        reservationId: detail.id, amount: String(form.get('amount')),
        method, received: method === 'CASH' || transferReceived,
      };
      paymentAttempt.current = { key: crypto.randomUUID(), body: paymentBody };
    }
    const result = await mutate('payments', paymentAttempt.current.body,
      t('Pembayaran dicatat.', 'Payment recorded.'), paymentAttempt.current.key);
    if (result !== 'unknown') paymentAttempt.current = null;
  }

  async function reviewPayment(event: FormEvent<HTMLFormElement>, payment: Payment, operation: 'verify' | 'reject') {
    event.preventDefault();
    if (!detail) return;
    const reason = String(new FormData(event.currentTarget).get('reason'));
    await mutate(`payments/${encodeURIComponent(payment.id)}/${operation}`, { version: detail.version, reason },
      operation === 'verify' ? t('Transfer diverifikasi dan dicatat.', 'Transfer verified and posted.') : t('Transfer ditolak.', 'Transfer rejected.'));
  }

  async function closeReservation(event: FormEvent<HTMLFormElement>, action: 'cancel' | 'no-show') {
    event.preventDefault();
    if (!detail) return;
    const reason = String(new FormData(event.currentTarget).get('reason'));
    await mutate(`reservations/${encodeURIComponent(detail.id)}/${action}`, { version: detail.version, reason },
      action === 'cancel' ? t('Reservasi dibatalkan.', 'Reservation cancelled.') : t('No-show dicatat.', 'No-show recorded.'));
  }

  return <section className="staff-page staff-page-reservations">
    <div className="staff-page-pane staff-reservation-list space-y-4">
      <div className="staff-pane-heading"><p className="staff-eyebrow">{t('RESERVASI', 'RESERVATIONS')}</p><h2>{t('Daftar booking', 'Booking list')}</h2><p>{t('Filter reservasi, lalu pilih baris untuk membuka detailnya.', 'Filter reservations, then select a row to open its details.')}</p></div>
      <div className="staff-filter-bar">
        <label className="grid gap-1">{t('Tanggal menginap', 'Stay date')}<input className={field} type="date" value={date} onChange={event => { setPage(1); setDate(event.target.value); }} /></label>
        <label className="grid gap-1">{t('Status', 'Status')}<select className={field} value={status} onChange={event => { setPage(1); setStatus(event.target.value); }}>
          <option value="">{t('Semua', 'All')}</option>
          {['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'].map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
        </select></label>
        <label className="grid gap-1">{t('Kode booking', 'Booking code')}<input className={field} value={search} maxLength={32} placeholder="VL-…" onChange={event => { setPage(1); setSearch(event.target.value); }} /></label>
      </div>
      {loading && <p role="status">{t('Memuat reservasi…', 'Loading reservations…')}</p>}
      {!loading && rows.length === 0 && <div className="staff-empty-state staff-empty-compact" role="status"><span className="staff-empty-icon" aria-hidden="true">01</span><div><h3>{t('Tidak ada reservasi', 'No reservations')}</h3><p>{t('Tidak ada reservasi yang cocok dengan filter ini.', 'No reservations match these filters.')}</p></div></div>}
      {rows.length > 0 && <div className="overflow-x-auto">
        <table className="w-full min-w-[38rem] text-left text-sm">
          <thead><tr><th className="p-2">{t('Kode', 'Code')}</th><th className="p-2">{t('Status', 'Status')}</th><th className="p-2">{t('Check-in', 'Check-in')}</th><th className="p-2">{t('Check-out', 'Check-out')}</th><th className="p-2">{t('Total', 'Total')}</th><th className="p-2"><span className="sr-only">{t('Aksi', 'Action')}</span></th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} className="border-t border-velora-border">
            <th className="p-2 font-medium" scope="row">{row.bookingCode}</th><td className="p-2">{row.status.replaceAll('_', ' ')}</td><td className="p-2">{row.checkInDate}</td><td className="p-2">{row.checkOutDate}</td><td className="p-2">{new Intl.NumberFormat(english ? 'en-ID' : 'id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(row.total))}</td>
            <td className="p-2"><button className={button} aria-pressed={selectedId === row.id} onClick={() => setSelectedId(row.id)}>{t('Detail', 'Details')}</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {pages > 1 && <div className="flex items-center gap-2"><button className={button} disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>{t('Sebelumnya', 'Previous')}</button><span>{page} / {pages}</span><button className={button} disabled={page >= pages || loading} onClick={() => setPage(value => value + 1)}>{t('Berikutnya', 'Next')}</button></div>}
    </div>

    <div className="staff-page-pane staff-reservation-detail space-y-4" aria-live="polite">
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error} <button className="underline" onClick={() => refresh()}>{t('Muat ulang', 'Reload')}</button></p>}
      {actionError && <p role="alert">{actionError}</p>}
      {detailLoading && <p role="status">{t('Memuat detail…', 'Loading details…')}</p>}
      {!detailLoading && !detail && <div className="staff-empty-state staff-empty-detail"><span className="staff-empty-icon" aria-hidden="true">↗</span><div><h2>{t('Detail reservasi', 'Reservation details')}</h2><p>{t('Pilih satu booking dari daftar untuk melihat tamu, pembayaran, dan tindakan berikutnya.', 'Select a booking to review its guest, payments, and available next actions.')}</p></div></div>}
      {detail && <>
        <div>
          <h2 className="font-heading text-xl">{detail.bookingCode}</h2>
          <p>{detail.status.replaceAll('_', ' ')} · {detail.source.replaceAll('_', ' ')}</p>
          <p>{detail.checkInDate} – {detail.checkOutDate} · {detail.guestCount} {t('tamu', 'guests')}</p>
          {detail.guest && <p>{detail.guest.fullName}<br />{detail.guest.email}<br />{detail.guest.phone}</p>}
          <p>{t('Total', 'Total')}: {amount(detail.total)} · {t('Sisa', 'Balance')}: {amount(detail.balance)}</p>
        </div>
        {detail.assignments?.length ? <div><h3 className="font-semibold">{t('Kamar yang dialokasikan', 'Assigned rooms')}</h3><ul className="list-inside list-disc">{detail.assignments.map(item => <li key={item.id}>{item.room.number} · {item.room.physicalStatus.replaceAll('_', ' ')} · {amount(item.rateSnapshot)} / {t('malam', 'night')}</li>)}</ul></div> : null}
        <div>
          <h3 className="font-semibold">{t('Ledger pembayaran', 'Payment ledger')}</h3>
          {payments.length === 0 ? <p className="text-sm text-velora-muted">{t('Belum ada pembayaran.', 'No payments yet.')}</p> : <ul className="space-y-2">{payments.map(payment => <li key={payment.id} className="rounded-lg border border-velora-border p-2">
            <p>{amount(payment.amount)} · {payment.method} · {payment.kind} · {payment.status}</p>
            {payment.postedAt && <p className="text-sm">{new Date(payment.postedAt).toLocaleString(english ? 'en-ID' : 'id-ID')}</p>}
            {canEdit && payment.status === 'PENDING_VERIFICATION' && payment.kind === 'PAYMENT' && <div className="grid gap-2 pt-2 sm:grid-cols-2">
              <form className="grid gap-2" onSubmit={event => void reviewPayment(event, payment, 'verify')}>
                <label className="grid gap-1">{t('Catatan verifikasi (cek mutasi di luar sistem)', 'Review note (verify outside the system)')}<input className={field} name="reason" maxLength={500} defaultValue={t('Transfer diverifikasi di luar sistem.', 'Transfer verified outside the system.')} required /></label>
                <button className={button} disabled={busy}>{t('Verifikasi transfer', 'Verify transfer')}</button>
              </form>
              <form className="grid gap-2" onSubmit={event => void reviewPayment(event, payment, 'reject')}>
                <label className="grid gap-1">{t('Alasan penolakan', 'Reason for rejection')}<input className={field} name="reason" maxLength={500} required /></label>
                <button className={button} disabled={busy}>{t('Tolak transfer', 'Reject transfer')}</button>
              </form>
            </div>}
          </li>)}</ul>}
        </div>
        {canEdit && detail.balance !== '0.00' && ['CONFIRMED', 'CHECKED_IN'].includes(detail.status) && <form className="grid gap-2 border-t border-velora-border pt-3 sm:grid-cols-2" onSubmit={event => void recordPayment(event)}>
          <h3 className="font-semibold sm:col-span-2">{t('Catat pembayaran manual yang sudah diterima', 'Record a manually received payment')}</h3>
          <label className="grid gap-1">{t('Jumlah', 'Amount')}<input className={field} name="amount" type="number" inputMode="decimal" min="0.01" max={detail.balance} step="0.01" defaultValue={detail.balance} required disabled={busy || paymentAttempt.current !== null} /></label>
          <label className="grid gap-1">{t('Metode', 'Method')}<select className={field} value={paymentMethod} onChange={event => { setPaymentMethod(event.target.value as 'CASH' | 'TRANSFER'); setTransferReceived(false); }} disabled={busy || paymentAttempt.current !== null}><option value="CASH">Cash</option><option value="TRANSFER">Transfer</option></select></label>
          {paymentMethod === 'TRANSFER' && <label className="flex min-h-11 items-center gap-2 sm:col-span-2"><input type="checkbox" checked={transferReceived} disabled={busy || paymentAttempt.current !== null} onChange={event => setTransferReceived(event.target.checked)} />{t('Transfer sudah dicek dan diterima di luar sistem (jika belum, masuk menunggu verifikasi)', 'Transfer was checked and received outside the system (otherwise it will wait for verification)')}</label>}
          <button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy}>{paymentAttempt.current ? t('Coba lagi dengan data sama', 'Retry with the same details') : t('Catat pembayaran', 'Record payment')}</button>
        </form>}
        {canEdit && detail.status === 'CONFIRMED' && <>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={guestVerified} onChange={event => setGuestVerified(event.target.checked)} />{t('Identitas tamu sudah diverifikasi', 'Guest identity has been verified')}</label>
          {detail.assignments?.some(item => item.room.physicalStatus !== 'READY') && <p className="text-sm text-velora-muted">{t('Semua kamar yang dialokasikan harus berstatus siap sebelum check-in.', 'All assigned rooms must be ready before check-in.')}</p>}
          <button className={button} disabled={busy || !guestVerified || !detail.assignments?.length || detail.assignments.some(item => item.room.physicalStatus !== 'READY')} onClick={() => void mutate(`reservations/${encodeURIComponent(detail.id)}/check-in`, { version: detail.version, guestVerified: true }, t('Check-in berhasil.', 'Check-in completed.'))}>{t('Check-in', 'Check in')}</button>
          <form className="grid gap-2 border-t border-velora-border pt-3" onSubmit={event => void closeReservation(event, 'cancel')}>
            <label className="grid gap-1">{t('Alasan pembatalan', 'Cancellation reason')}<input className={field} name="reason" maxLength={500} required /></label>
            <button className={button} disabled={busy}>{t('Batalkan reservasi', 'Cancel reservation')}</button>
          </form>
          {detail.checkInDate < hotelToday() && <form className="grid gap-2" onSubmit={event => void closeReservation(event, 'no-show')}>
            <label className="grid gap-1">{t('Alasan no-show', 'No-show reason')}<input className={field} name="reason" maxLength={500} required /></label>
            <button className={button} disabled={busy}>{t('Catat no-show', 'Record no-show')}</button>
          </form>}
        </>}
        {canEdit && detail.status === 'CHECKED_IN' && <>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={settlementConfirmed} onChange={event => setSettlementConfirmed(event.target.checked)} />{t('Saldo sudah lunas dan penyelesaian dikonfirmasi', 'Balance is settled and checkout is confirmed')}</label>
          <button className={button} disabled={busy || !settlementConfirmed || Number(detail.balance) > 0} onClick={() => void mutate(`reservations/${encodeURIComponent(detail.id)}/check-out`, { version: detail.version, settlementConfirmed: true }, t('Check-out berhasil dan invoice diterbitkan.', 'Check-out completed and invoice issued.'))}>{t('Check-out dan buat invoice', 'Check out and issue invoice')}</button>
        </>}
        {detail.invoiceId && <a className={button + ' inline-flex items-center'} href={`/api/v1/invoices/${encodeURIComponent(detail.invoiceId)}/pdf`} target="_blank" rel="noreferrer">{t('Unduh invoice PDF', 'Download invoice PDF')}</a>}
      </>}
    </div>
  </section>;
}
