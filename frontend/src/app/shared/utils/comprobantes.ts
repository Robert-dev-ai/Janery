import { SolicitudDeposito, SolicitudRetiro } from '../../core/services/api';
import { DatosRecibo } from './recibo';
import { primerNombre } from './whatsapp';

/**
 * Categoría «Comprobantes» de WhatsApp (06/12/2026): todo movimiento de dinero de una persona lleva su comprobante en PDF
 * con el logo de Janery y un mensaje corto. Aquí se arman los de retiros y depósitos; el de un cobro de ventanilla lo arma
 * la ventanilla, que tiene el desglose de cada pago.
 */
export interface Comprobante {
  datos: DatosRecibo;
  texto: string;
}

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const cuando = (fecha: Date) => fecha.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' });

/** Dinero entregado a la persona: en efectivo o por transferencia a su banco. */
export function comprobanteRetiro(r: SolicitudRetiro): Comprobante {
  const fecha = new Date(r.resueltaEn ?? r.fecha);
  const forma = r.medio === 'EFECTIVO' ? 'Efectivo' : `Transferencia a ${r.banco?.banco ?? 'su banco'}`;
  const detalles = r.costo > 0 ? [`Costo de la transferencia: ${USD.format(r.costo)}, descontado de su saldo`] : [];
  const datos: DatosRecibo = {
    codigo: r.codigo, fecha, pagador: r.titular, forma, total: r.importe,
    lineas: [{ descripcion: 'Retiro de dinero', importe: r.importe, detalles }],
    titulo: 'Comprobante de retiro', etiquetaPersona: 'Recibió', etiquetaForma: 'Entregado', pie: 'Gracias por su confianza',
  };
  const texto = [
    `*Caja Familiar Janery* · Retiro ${r.codigo}`,
    '',
    `Hola ${primerNombre(r.titular)}, le entregamos *${USD.format(r.importe)}* (${forma.toLowerCase()}) el ${cuando(fecha)}.`,
    ...(r.costo > 0 ? ['', `El costo de la transferencia (${USD.format(r.costo)}) se descontó de su saldo.`] : []),
    '',
    'Le enviamos el comprobante. Gracias por su confianza.',
  ].join('\n');
  return { datos, texto };
}

/** Depósito a su cuenta, o pago de varias cosas, confirmado por el personal. */
export function comprobanteDeposito(s: SolicitudDeposito): Comprobante {
  const fecha = new Date(s.resueltaEn ?? s.fecha);
  const forma = s.medio === 'EFECTIVO' ? 'Efectivo' : 'Transferencia';
  const lineas = s.pago && s.destinos.length
    ? s.destinos.map((d) => ({ descripcion: d.descripcion, importe: d.importe, detalles: [] }))
    : [{ descripcion: 'Depósito a su cuenta principal', importe: s.importe, detalles: [] }];
  const datos: DatosRecibo = {
    codigo: s.codigo, fecha, pagador: s.titular, forma, total: s.importe, lineas,
    titulo: s.pago ? 'Recibo de pago' : 'Comprobante de depósito', etiquetaPersona: s.pago ? 'Pagó' : 'Depositó',
    pie: s.pago ? 'Gracias por su pago' : 'Gracias por su confianza',
  };
  const texto = [
    `*Caja Familiar Janery* · ${s.pago ? 'Pago' : 'Depósito'} ${s.codigo}`,
    '',
    s.pago
      ? `Hola ${primerNombre(s.titular)}, confirmamos su pago de *${USD.format(s.importe)}* (${forma.toLowerCase()}) el ${cuando(fecha)}.`
      : `Hola ${primerNombre(s.titular)}, confirmamos su depósito de *${USD.format(s.importe)}* (${forma.toLowerCase()}) el ${cuando(fecha)}. Ya está en su cuenta principal.`,
    ...(s.pago ? ['', ...lineas.map((l) => `• ${l.descripcion}: ${USD.format(l.importe)}`)] : []),
    '',
    'Le enviamos el comprobante. Gracias.',
  ].join('\n');
  return { datos, texto };
}
