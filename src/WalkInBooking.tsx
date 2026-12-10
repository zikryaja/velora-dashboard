import { useEffect, useRef, useState, type FormEvent } from 'react';

type RoomType = { id: string; nameId: string; nameEn: string; baseRate: string; active: boolean; published: boolean };
type Stay = { roomTypeId: string; checkInDate: string; checkOutDate: string; adults: number; children: number; roomCount: number };
type Quote = { quoteId: string; total: string; currency: string; nights: number; expiresInSeconds: number };
type Reservation = { bookingCode: string; status: string; checkInDate: string; checkOutDate: string; total: string };

const field = 'min-h-11 w-full rounded-lg border border-velora-border bg-velora-surface px-3';
const button = 'min-h-11 rounded-lg border border-velora-border px-3 disabled:cursor-not-allowed disabled:opacity-50';

function hotelDate(offset = 0, from?: string) {
  const base = from
    ? from.split('-').map(Number)
    : new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date()).split('-').map(Number);
  return new Date(Date.UTC(base[0], base[1] - 1, base[2] + offset)).toISOString().slice(0, 10);
}

export function WalkInBooking({ english }: { english: boolean }) {
  const t = (id: string, en: string) => english ? en : id;
  const [types, setTypes] = useState<RoomType[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [typesFailed, setTypesFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [stay, setStay] = useState<Stay>(() => ({
    roomTypeId: '', checkInDate: hotelDate(1), checkOutDate: hotelDate(2), adults: 1, children: 0, roomCount: 1,
  }));
  const [quote, setQuote] = useState<Quote | null>(null);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'quote' | 'contact' | 'request' | null>(null);
  const attempt = useRef<{ key: string; body: object } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingTypes(true);
    setTypesFailed(false);
    async function loadTypes() {
      try {
        const all: RoomType[] = [];
        let page = 1;
        let totalPages = 1;
        while (page <= totalPages) {
          const response = await fetch(`/api/v1/room-types?page=${page}&limit=100`, {
            credentials: 'same-origin', signal: controller.signal,
          });
          if (!response.ok) throw new Error('Room types unavailable');
          const result = await response.json();
          all.push(...result.data);
          totalPages = result.meta.totalPages;
          page += 1;
        }
        if (!controller.signal.aborted) {
          const available = all.filter(type => type.active && type.published);
          setTypes(available);
          setStay(current => ({ ...current, roomTypeId: current.roomTypeId || available[0]?.id || '' }));
        }
      } catch {
        if (!controller.signal.aborted) setTypesFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoadingTypes(false);
      }
    }
    void loadTypes();
    return () => controller.abort();
  }, [reload]);

  const selectedType = types.find(type => type.id === stay.roomTypeId);
  const locale = english ? 'en-ID' : 'id-ID';
  const money = (amount: string, currency: string) => new Intl.NumberFormat(locale, {
    style: 'currency', currency, maximumFractionDigits: 0,
  }).format(Number(amount));

  async function requestQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedType) return;
    setBusy(true);
    setError(null);
    setQuote(null);
    attempt.current = null;
    try {
      const response = await fetch('/api/v1/public/booking/quote', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify(stay),
      });
      if (!response.ok) throw new Error(String(response.status));
      const result = await response.json();
      setQuote(result.data);
    } catch {
      setError('quote');
    } finally {
      setBusy(false);
    }
  }

  async function createReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || busy) return;
    if (!attempt.current) {
      const form = new FormData(event.currentTarget);
      attempt.current = {
        key: crypto.randomUUID(),
        body: {
          quoteId: quote.quoteId,
          guest: { fullName: form.get('fullName'), email: form.get('email'), phone: form.get('phone') },
          paymentChoice: 'PAY_AT_HOTEL', policyConsent: true,
        },
      };
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/reservations', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.current.key },
        body: JSON.stringify(attempt.current.body),
      });
      if (!response.ok) {
        if (response.status === 400) {
          attempt.current = null;
          setError('contact');
        } else if (response.status === 409) {
          attempt.current = null;
          setQuote(null);
          setError('quote');
        } else {
          setError('request');
        }
        return;
      }
      const result = await response.json();
      setReservation(result.data);
      attempt.current = null;
    } catch {
      // Keep the same payload and key so a retry cannot create a duplicate booking.
      setError('request');
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    setQuote(null);
    setReservation(null);
    setError(null);
    attempt.current = null;
  }

  if (reservation) return <section className="staff-page staff-page-walkin staff-page-confirmed" aria-labelledby="walk-in-confirmed">
    <div role="status">
      <h2 id="walk-in-confirmed" className="font-heading text-xl">{t('Reservasi berhasil dibuat', 'Reservation created')}</h2>
      <p>{t('Kode reservasi', 'Booking code')}: <strong>{reservation.bookingCode}</strong></p>
      <p>{reservation.checkInDate} – {reservation.checkOutDate} · {money(reservation.total, 'IDR')}</p>
      <p>{t('Metode: bayar di hotel. Pembayaran belum dicatat.', 'Payment: pay at hotel. No payment has been recorded.')}</p>
    </div>
    <button className={button} onClick={startOver}>{t('Buat reservasi walk-in lagi', 'Create another walk-in booking')}</button>
  </section>;

  return <section className="staff-page staff-page-walkin" aria-labelledby="walk-in-title">
    <div>
      <h2 id="walk-in-title" className="font-heading text-xl">{t('Reservasi walk-in', 'Walk-in reservation')}</h2>
      <p className="text-sm text-velora-muted">{t('Pilih kamar dan tanggal untuk melihat harga dari API. Kamar dialokasikan otomatis saat reservasi dibuat.', 'Choose a room type and dates to get a live quote. A room is assigned when the reservation is created.')}</p>
    </div>
    {!loadingTypes && !typesFailed && types.length > 0 && <ol className="staff-booking-steps" aria-label={t('Tahapan reservasi', 'Booking steps')}>
      <li className={!quote ? 'is-current' : 'is-complete'}><span>01</span>{t('Pilih kamar & tanggal', 'Choose room & dates')}</li>
      <li className={quote ? 'is-current' : ''}><span>02</span>{t('Data tamu & konfirmasi', 'Guest details & confirm')}</li>
    </ol>}
    {loadingTypes && <p role="status">{t('Memuat tipe kamar…', 'Loading room types…')}</p>}
    {typesFailed && <p role="alert">{t('Tipe kamar gagal dimuat.', 'Could not load room types.')} <button className="underline" onClick={() => setReload(value => value + 1)}>{t('Coba lagi', 'Retry')}</button></p>}
    {!loadingTypes && !typesFailed && types.length === 0 && <div className="staff-empty-state" role="status"><span className="staff-empty-icon" aria-hidden="true">✦</span><div><p className="staff-eyebrow">{t('RESERVASI BARU', 'NEW RESERVATION')}</p><h3>{t('Tipe kamar belum tersedia', 'No room types available')}</h3><p>{t('Reservasi walk-in bisa dibuat setelah tipe kamar dipublikasikan.', 'Walk-in bookings are available after a room type has been published.')}</p></div></div>}

    {!loadingTypes && !typesFailed && types.length > 0 && !quote && <form className="grid gap-3 sm:grid-cols-2" onSubmit={requestQuote}>
      <label className="grid gap-1 sm:col-span-2">{t('Tipe kamar', 'Room type')}
        <select className={field} value={stay.roomTypeId} required onChange={event => setStay(value => ({ ...value, roomTypeId: event.target.value }))}>
          {types.map(type => <option key={type.id} value={type.id}>{english ? type.nameEn : type.nameId} · {money(type.baseRate, 'IDR')} / {t('malam', 'night')}</option>)}
        </select>
      </label>
      <label className="grid gap-1">{t('Check-in', 'Check-in')}<input className={field} type="date" min={hotelDate()} value={stay.checkInDate} required onChange={event => setStay(value => ({
        ...value, checkInDate: event.target.value,
        ...(value.checkOutDate <= event.target.value ? { checkOutDate: hotelDate(1, event.target.value) } : {}),
      }))} /></label>
      <label className="grid gap-1">{t('Check-out', 'Check-out')}<input className={field} type="date" min={hotelDate(1, stay.checkInDate)} value={stay.checkOutDate} required onChange={event => setStay(value => ({ ...value, checkOutDate: event.target.value }))} /></label>
      <label className="grid gap-1">{t('Dewasa', 'Adults')}<input className={field} type="number" min={1} max={300} value={stay.adults} required onChange={event => setStay(value => ({ ...value, adults: Number(event.target.value) }))} /></label>
      <label className="grid gap-1">{t('Anak', 'Children')}<input className={field} type="number" min={0} max={300} value={stay.children} onChange={event => setStay(value => ({ ...value, children: Number(event.target.value) }))} /></label>
      <label className="grid gap-1">{t('Jumlah kamar', 'Rooms')}<input className={field} type="number" min={1} max={10} value={stay.roomCount} required onChange={event => setStay(value => ({ ...value, roomCount: Number(event.target.value) }))} /></label>
      <div className="flex items-end"><button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy || !selectedType}>{busy ? t('Memeriksa harga…', 'Getting quote…') : t('Lihat harga', 'Get quote')}</button></div>
    </form>}

    {quote && selectedType && <form className="grid max-w-2xl gap-3" onSubmit={createReservation}>
      <div className="staff-quote-summary">
        <p><strong>{english ? selectedType.nameEn : selectedType.nameId}</strong> · {stay.checkInDate} – {stay.checkOutDate}</p>
        <p>{quote.nights} {t('malam', 'nights')} · {stay.roomCount} {t('kamar', 'rooms')} · {t('Total', 'Total')}: <strong>{money(quote.total, quote.currency)}</strong></p>
        <p className="text-sm text-velora-muted">{t('Harga dikunci untuk 10 menit. Ketersediaan akan diperiksa kembali saat disimpan.', 'Quote expires in 10 minutes. Availability is checked again when saved.')}</p>
      </div>
      <label className="grid gap-1">{t('Nama lengkap tamu', 'Guest full name')}<input className={field} name="fullName" autoComplete="name" maxLength={120} required disabled={busy || attempt.current !== null} /></label>
      <label className="grid gap-1">Email<input className={field} name="email" type="email" autoComplete="email" maxLength={254} required disabled={busy || attempt.current !== null} /></label>
      <label className="grid gap-1">{t('Nomor telepon', 'Phone number')}<input className={field} name="phone" type="tel" autoComplete="tel" maxLength={32} required disabled={busy || attempt.current !== null} /></label>
      {error && <p role="alert">{error === 'contact' ? t('Periksa nama, email, dan nomor telepon tamu.', 'Check the guest name, email, and phone number.') : error === 'quote' ? t('Harga atau ketersediaan berubah. Minta harga baru sebelum melanjutkan.', 'Price or availability changed. Request a new quote to continue.') : t('Status reservasi belum dapat dipastikan. Coba lagi dengan data yang sama sebelum membuat reservasi lain.', 'Reservation status could not be confirmed. Retry with the same details before creating another booking.')}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={button + ' bg-velora-gold text-[#151515]'} disabled={busy}>{busy ? t('Menyimpan…', 'Saving…') : attempt.current ? t('Coba lagi dengan data yang sama', 'Retry with the same details') : t('Buat reservasi · bayar di hotel', 'Create reservation · pay at hotel')}</button>
        {!attempt.current && <button className={button} type="button" disabled={busy} onClick={startOver}>{t('Ubah pilihan kamar', 'Change room selection')}</button>}
      </div>
    </form>}
  </section>;
}
