import { FilaHoja } from '../../core/services/api';

/**
 * El libro diario más compacto (pedido del propietario, 11/12/2026): el fondo de reserva y las ganancias de los ahorros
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
  { clave: 'ganancias', titulo: 'Ganancias de ahorros', conceptos: ['INTERES', 'INTERES_AHORRO', 'INTERES_PRINCIPAL'] },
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
