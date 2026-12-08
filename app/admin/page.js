import { redirect } from 'next/navigation';
import { db } from '@/lib/slots';
import { isAdmin } from '@/lib/admin';
import DayView from './DayView';
import { paySupported } from '@/lib/notify';

export const dynamic = 'force-dynamic';

const TZ = '-05:00';
const today = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(+new Date(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

export default async function Admin({ searchParams }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date || '') ? sp.date : today();
  const [m, d] = [+date.slice(5, 7), +date.slice(8, 10)];

  const payCols = (await paySupported()) ? ',paid_amount,paid_method' : ''; // columnas de migration-15
  const [{ data }, { data: bdays }, { data: cfg }] = await Promise.all([
    db.from('appointments')
      .select('id,client_id,service_id,starts_at,ends_at,status,price,early_fee,notes,client_note,manage_token,group_id,guest_name,checked_in_at,started_at,change_starts_at,services(name,service_categories(name)),stylists(name),clients(full_name,phone,internal_notes)' + payCols)
      .gte('starts_at', `${date}T00:00:00${TZ}`).lte('starts_at', `${date}T23:59:59${TZ}`)
      .neq('status', 'cancelled').order('starts_at'),
    db.from('clients').select('id,full_name').eq('birthday_month', m).eq('birthday_day', d),
    db.from('salon_settings').select('reschedule_min_hours,early_bonus').eq('id', 1).single(),
  ]);
  const hours = cfg?.reschedule_min_hours ?? 10;
  const { data: bh } = await db.from('business_hours').select('*').eq('weekday', new Date(date + 'T12:00:00Z').getUTCDay()).maybeSingle();
  const openMin = bh?.open_time ? +bh.open_time.slice(0, 2) * 60 + +bh.open_time.slice(3, 5) : 0;
  const tm = (t) => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);
  const lunch = bh?.is_open !== false && tm(bh?.lunch_start) != null && tm(bh?.lunch_end) > tm(bh?.lunch_start) ? { s: tm(bh.lunch_start), e: tm(bh.lunch_end) } : null;
  const appts = (data || []).map((a) => {
    const w = new Date(+new Date(a.starts_at) - 5 * 3600000);
    return { ...a, early: !!openMin && w.getUTCHours() * 60 + w.getUTCMinutes() < openMin };
  });
  const METHOD_NAME = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', otro: 'Otro' };
  const byMethod = {};
  appts.forEach((a) => { if (a.paid_amount != null) byMethod[a.paid_method || 'efectivo'] = (byMethod[a.paid_method || 'efectivo'] || 0) + +a.paid_amount; });
  const paidTotal = Object.values(byMethod).reduce((n, v) => n + v, 0);
  const label = new Date(date + 'T12:00:00Z')
    .toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <main className="wide">
      <div className="nav">
        <a href={`/admin?date=${shift(date, -1)}`}>‹ Anterior</a>
        <a href={`/admin?date=${today()}`}>Hoy</a>
        <a href={`/admin?date=${shift(date, 1)}`}>Siguiente ›</a>
      </div>
      <h1 className="dayh">{label.charAt(0).toUpperCase() + label.slice(1)}</h1>
      <p className="sub-note">{(data || []).filter((x) => x.status !== 'pending').length} {(data || []).filter((x) => x.status !== 'pending').length === 1 ? 'cita' : 'citas'}{(data || []).some((x) => x.status === 'pending') && ` · ${(data || []).filter((x) => x.status === 'pending').length} por confirmar`}</p>
      {paidTotal > 0 && <p className="paid-sum">💵 Cobrado este día: <b>${paidTotal.toFixed(2).replace(/\.00$/, '')}</b>{Object.entries(byMethod).map(([k, v]) => <span key={k}>{METHOD_NAME[k] || k} ${v.toFixed(2).replace(/\.00$/, '')}</span>)}</p>}
      {bdays?.length > 0 && <p className="bday">🎂 Cumpleaños: {bdays.map((b) => b.full_name).join(', ')}</p>}
      <DayView lunch={lunch} appts={appts} date={date} isToday={date === today()} policyHours={hours} bonus={cfg?.early_bonus} />
    </main>
  );
}
