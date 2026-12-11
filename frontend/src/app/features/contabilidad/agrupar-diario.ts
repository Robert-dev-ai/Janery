import { FilaHoja } from '../../core/services/api';
import { nombreConcepto } from '../../shared/utils/etiquetas';

/**
 * El libro diario más compacto (pedido del propietario, 11/12/2026): el fondo de reserva y el interés pagado a los ahorros
 * llegan a ocupar muchas filas, así que van juntos al inicio, cada uno en una fila que se despliega al pulsarla.
 */
export interface GrupoDiario {
  clave: string;
  titulo: string;
  /** De la más nueva a la más antigua. */
  filas: FilaHoja[];
  entra: number;
  sale: number;
  cuentas: Record<string, number>;
}

const GRUPOS: { clave: string; titulo: string; conceptos: string[] }[] = [
  { clave: 'reserva', titulo: 'Fondo de reserva', conceptos: ['RESERVA', 'RESERVA_DE_GANANCIA', 'TRASPASO_A_RESERVA'] },
  // Lo que la caja paga de interés a los ahorros y a la cuenta principal: no es ganancia de la caja.
  { clave: 'intereses', titulo: 'Pago de intereses', conceptos: ['INTERES', 'INTERES_AHORRO', 'INTERES_PRINCIPAL'] },
];

/** Recibe las filas de la más nueva a la más antigua; las agrupadas salen del resto. */
export function agruparDiario(recientes: FilaHoja[]): { grupos: GrupoDiario[]; resto: FilaHoja[] } {
  const grupos = GRUPOS.map((g) => ({ clave: g.clave, titulo: g.titulo, filas: [] as FilaHoja[], entra: 0, sale: 0, cuentas: {} as Record<string, number> }));
  const resto: FilaHoja[] = [];
  for (const f of recientes) {
    const i = GRUPOS.findIndex((g) => g.conceptos.includes(f.concepto));
    if (i < 0) {
      resto.push(f);
      continue;
    }
    const g = grupos[i];
    g.filas.push(f);
    g.entra = redondear(g.entra + f.entra);
    g.sale = redondear(g.sale + f.sale);
    for (const [linea, valor] of Object.entries(f.cuentas)) {
      g.cuentas[linea] = redondear((g.cuentas[linea] ?? 0) + valor);
    }
  }
  return { grupos: grupos.filter((g) => g.filas.length), resto };
}

/**
 * Lo que se movió en una operación que no tocó la caja (de una cuenta a otra): el mayor cambio entre sus cuentas. Se muestra
 * como ingreso y egreso por el mismo monto, como en la hoja de Excel de la caja. Cero si
 * la caja se movió, porque entonces ya se ve en Ingresos o Egresos.
 */
export function montoInterno(f: { entra: number; sale: number; cuentas: Record<string, number> }): number {
  if (f.entra || f.sale) {
    return 0;
  }
  return Object.values(f.cuentas).reduce((mayor, v) => Math.max(mayor, Math.abs(v)), 0);
}

function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Nombre corto de la fila en el diario. Lo que entra o sale de la cuenta principal dice «cta. principal», para no
 * confundirlo con los ahorros; un registro manual dice solo eso y su descripción se ve al pulsar la fila.
 */
const TITULOS: Record<string, string> = {
  DEPOSITO_CUENTA: 'Depósito cta. principal',
  RETIRO_CUENTA: 'Retiro cta. principal',
};

export function tituloFila(concepto: string): string {
  if (concepto?.startsWith('MANUAL: ')) {
    return 'Registro manual';
  }
  return TITULOS[concepto] ?? nombreConcepto(concepto);
}

/** Lo que el nombre corto deja fuera: la descripción del registro manual. */
export function explicacionFila(concepto: string): string | null {
  return concepto?.startsWith('MANUAL: ') ? concepto.slice(8) : null;
}

/** Solo el primer nombre: «Jeaneth De La Cruz» → «Jeaneth». En el diario los nombres van nombre y apellido. */
export function nombreFila(quien: string | null): string {
  return quien?.trim().split(/\s+/)[0] ?? '';
}
