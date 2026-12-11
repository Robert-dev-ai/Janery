import { FilaHoja } from '../../core/services/api';
import { agruparDiario, explicacionFila, montoInterno, nombreFila, tituloFila } from './agrupar-diario';

const fila = (concepto: string, cambios: Partial<FilaHoja> = {}): FilaHoja => ({
  fecha: '2026-12-10T15:00:00Z', operacionId: 1, concepto, quien: 'Ana', entra: 0, sale: 0, caja: 100, cuentas: {}, ...cambios,
});

describe('agruparDiario', () => {
  it('junta la reserva y las ganancias de ahorros y deja lo demás en orden', () => {
    const { grupos, resto } = agruparDiario([
      fila('PAGO_INTERES', { entra: 10 }),
      fila('INTERES_AHORRO', { cuentas: { '2.1': 0.1, '5.1': 0.1 } }),
      fila('RESERVA', { cuentas: { '3.5': 2, '3.7': -2 } }),
      fila('INTERES', { cuentas: { '2.2': 0.2, '5.1': 0.2 } }),
      fila('DEPOSITO', { entra: 5 }),
    ]);
    expect(resto.map((f) => f.concepto)).toEqual(['PAGO_INTERES', 'DEPOSITO']);
    expect(grupos.map((g) => g.titulo)).toEqual(['Fondo de reserva', 'Pago de intereses']);
    const ganancias = grupos[1];
    expect(ganancias.filas.length).toBe(2);
    expect(ganancias.cuentas).toEqual({ '2.1': 0.1, '5.1': 0.3, '2.2': 0.2 });
  });

  it('sin reserva ni ganancias no hay grupos', () => {
    expect(agruparDiario([fila('DEPOSITO', { entra: 5 })]).grupos).toEqual([]);
  });
});

describe('montoInterno', () => {
  it('es lo que pasó de una cuenta a otra cuando la caja no se movió', () => {
    expect(montoInterno(fila('DEPOSITO_AHORRO', { cuentas: { '2.1': -25, '2.2': 25 } }))).toBe(25);
    expect(montoInterno(fila('PAGO', { entra: 10, cuentas: { '2.1': 10 } }))).toBe(0);
  });
});

describe('tituloFila', () => {
  it('separa la cuenta principal de los ahorros y acorta el registro manual', () => {
    expect(tituloFila('DEPOSITO_CUENTA')).toBe('Depósito cta. principal');
    expect(tituloFila('RETIRO_CUENTA')).toBe('Retiro cta. principal');
    expect(tituloFila('MANUAL: Compra de sillas')).toBe('Registro manual');
    expect(explicacionFila('MANUAL: Compra de sillas')).toBe('Compra de sillas');
    expect(explicacionFila('DEPOSITO_CUENTA')).toBeNull();
  });
});

describe('nombreFila', () => {
  it('deja solo el primer nombre', () => {
    expect(nombreFila('Jeaneth De La Cruz')).toBe('Jeaneth');
    expect(nombreFila('Janery')).toBe('Janery');
    expect(nombreFila(null)).toBe('');
  });
});
