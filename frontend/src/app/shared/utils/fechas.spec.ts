import { fechaCorta, fechaHora } from './fechas';

describe('fechas', () => {
  it('escribe día/mes/año con la hora de Ecuador', () => {
    // 02:05 en UTC son las 21:05 del día anterior en Ecuador.
    const fecha = new Date('2026-01-05T02:05:00Z');
    expect(fechaCorta(fecha)).toBe('04/01/2026');
    expect(fechaHora(fecha)).toBe('04/01/2026 21:05');
  });
});
