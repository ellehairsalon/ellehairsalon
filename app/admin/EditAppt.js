'use client';
import { useState, useEffect, useMemo } from 'react';

const today = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
const plus = (d, n) => new Date(+new Date(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ymd = (iso) => new Date(+new Date(iso) - 5 * 3600000).toISOString().slice(0, 10);
const dayName = (d) => { const t = new Date(d + 'T12:00:00Z').toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); return t[0].toUpperCase() + t.slice(1); };

// "Modificar cita": cambiar el día y la hora con los mismos botones de 15 min de "Nueva cita".
export default function EditAppt({ a, group, hm, onClose, onSave, busy }) {
  const rows = useMemo(() => [...group].sort((x, y) => +new Date(x.starts_at) - +new Date(y.starts_at)), [group]);
  const first = rows[0];
  const [date, setDate] = useState(ymd(first.starts_at));
  const [slots, setSlots] = useState(null);
  const [slot, setSlot] = useState(null);

  useEffect(() => {
    let live = true;
    setSlots(null); setSlot(null);
    fetch(`/api/admin/slots?services=${rows.map((r) => r.service_id).join(',')}&date=${date}&ignore=${rows.map((r) => r.id).join(',')}`)
      .then((r) => r.json()).then((j) => live && setSlots(j.slots || [])).catch(() => live && setSlots([]));
    return () => { live = false; };
  }, [date]);

  const groups = useMemo(() => {
    const g = [{ k: 'e', label: '🌅 Turno prioritario', items: (slots || []).filter((x) => x.early) }, { k: 'a', label: 'Mañana', items: [] }, { k: 'p', label: 'Tarde', items: [] }, { k: 'n', label: 'Noche', items: [] }];
    for (const x of (slots || []).filter((y) => !y.early)) g[+x.time.slice(0, 2) < 12 ? 1 : +x.time.slice(0, 2) < 18 ? 2 : 3].items.push(x);
    return g.filter((x) => x.items.length);
  }, [slots]);
  const chosen = slots?.find((x) => x.starts_at === slot);
  const same = chosen && +new Date(chosen.starts_at) === +new Date(first.starts_at);
  const who = a.guest_name || a.clients.full_name;

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Modificar cita" onClick={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={onClose} aria-label="Cerrar">✕</button>
        <h2>Modificar cita</h2>
        <p className="pay-who">{who} · {rows.map((r) => r.services.name).join(' + ')}</p>
        <p className="note">Ahora: {dayName(ymd(first.starts_at))}, {hm(first.starts_at)}</p>
        <div className="nd-days">
          <button className={date === today() ? 'on' : ''} onClick={() => setDate(today())}>Hoy</button>
          <button className={date === plus(today(), 1) ? 'on' : ''} onClick={() => setDate(plus(today(), 1))}>Mañana</button>
          <input type="date" value={date} min={today()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Elegir otro día" />
        </div>
        <p className="nd-dayname">{dayName(date)}</p>
        {slots === null && <p className="note">Buscando horarios…</p>}
        {slots && groups.length === 0 && <p className="note">No hay horarios libres este día. Prueba con otro día.</p>}
        {groups.map((g) => (
          <div key={g.k} className="nd-grp"><span>{g.label}</span>
            <div>{g.items.map((x) => <button key={x.starts_at} className={'nd-slot' + (slot === x.starts_at ? ' on' : '') + (x.early ? ' early' : '')} onClick={() => setSlot(x.starts_at)}>{x.time}</button>)}</div>
          </div>
        ))}
        <button className="btn primary full" style={{ marginTop: 16 }} disabled={busy || !chosen || same} onClick={() => onSave(chosen.starts_at)}>
          {chosen ? (same ? 'Esa es la hora actual' : `Mover a las ${chosen.time}`) : 'Elige una hora'}
        </button>
        <p className="note" style={{ marginTop: 8 }}>El aviso para el cliente queda en Pendientes, para enviarlo por WhatsApp.</p>
      </div>
    </div>
  );
}
