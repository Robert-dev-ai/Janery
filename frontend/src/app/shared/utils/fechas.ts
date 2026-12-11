/** Fechas como 11/12/2026 y 11/12/2026 15:42, en la hora de Ecuador (pedido del propietario, 11/12/2026). */
const PARTES = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Guayaquil',
});

function partes(fecha: Date): Record<string, string> {
  return Object.fromEntries(PARTES.formatToParts(fecha).map((p) => [p.type, p.value]));
}

export function fechaCorta(fecha: Date): string {
  const p = partes(fecha);
  return `${p['day']}/${p['month']}/${p['year']}`;
}

export function fechaHora(fecha: Date): string {
  const p = partes(fecha);
  return `${p['day']}/${p['month']}/${p['year']} ${p['hour']}:${p['minute']}`;
}
