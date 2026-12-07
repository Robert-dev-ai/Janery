import { DatosRecibo } from './recibo';

/**
 * Mensajes de WhatsApp desde el número de Janery, a un clic (decisión del propietario, 06/12/2026): el botón abre el chat
 * de la persona con el texto ya escrito y quien atiende solo pulsa enviar. No hay envío automático ni servicio de pago:
 * es un enlace wa.me, que abre WhatsApp Web, la app de escritorio o la del celular.
 */

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/**
 * El enlace para escribirle a ese número, o null si no tiene uno válido. El teléfono se guarda con +593, pero uno
 * escrito como celular de Ecuador (0991234567) también sirve: WhatsApp necesita el código del país en lugar del 0.
 */
export function enlaceWhatsapp(telefono: string | null | undefined, texto: string): string | null {
  let digitos = (telefono ?? '').replace(/\D/g, '');
  if (digitos.length === 10 && digitos.startsWith('0')) {
    digitos = `593${digitos.slice(1)}`;
  }
  if (digitos.length < 11) {
    return null;
  }
  return `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`;
}

/** El primer nombre, para saludar: «Guachala Lesly» se guarda apellido primero. */
export function primerNombre(nombreCompleto: string): string {
  const partes = nombreCompleto.trim().split(/\s+/);
  return partes.length > 1 ? partes[partes.length - 1] : partes[0] ?? '';
}

/** El recibo de un cobro como mensaje. Los asteriscos son negrita en WhatsApp. */
export function textoRecibo(d: DatosRecibo, nombre: string): string {
  const fecha = d.fecha.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' });
  const lineas = d.lineas.map((l) => `• ${l.descripcion}: ${USD.format(l.importe)}`);
  return [
    `*Caja Familiar Janery*${d.codigo ? ` · Recibo ${d.codigo}` : ''}`,
    '',
    `Hola ${nombre}, registramos su pago de *${USD.format(d.total)}* (${d.forma.toLowerCase()}) el ${fecha}.`,
    '',
    ...lineas,
    '',
    'Gracias por su pago.',
  ].join('\n');
}

/** Aviso de que se rechazó lo que la persona pidió (categoría «Avisos de trámites»), con el motivo. */
export function avisoRechazo(titular: string, que: string, codigo: string, importe: number, motivo: string | null): string {
  return [
    `*Caja Familiar Janery* · ${que.charAt(0).toUpperCase()}${que.slice(1)} ${codigo}`,
    '',
    `Hola ${primerNombre(titular)}, no pudimos aceptar su ${que} de *${USD.format(importe)}*.`,
    ...(motivo ? ['', `Motivo: ${motivo}`] : []),
    '',
    'Si tiene dudas, escríbanos por aquí.',
  ].join('\n');
}

/** Categoría «Avisos de trámites»: su crédito se aprobó (y se desembolsó) o se rechazó. */
export function avisoCredito(c: { titular: string; codigo: string; importe: number; estado: string; motivoRechazo: string | null }): string {
  const nombre = primerNombre(c.titular);
  const cabecera = `*Caja Familiar Janery* · Crédito ${c.codigo}`;
  if (c.estado === 'RECHAZADO') {
    return [cabecera, '', `Hola ${nombre}, su solicitud de crédito por *${USD.format(c.importe)}* no fue aprobada.`,
      ...(c.motivoRechazo ? ['', `Motivo: ${c.motivoRechazo}`] : []), '', 'Si tiene dudas, escríbanos por aquí.'].join('\n');
  }
  return [cabecera, '', `Hola ${nombre}, su crédito por *${USD.format(c.importe)}* fue aprobado y el dinero ya está en su cuenta principal.`,
    '', 'Puede ver sus letras y fechas de pago en Janery, en «Créditos y cuotas».'].join('\n');
}

/** Categoría «Avisos de trámites»: registramos su solicitud de crédito en la ventanilla. */
export function avisoSolicitudCredito(titular: string, tipo: string, importe: number): string {
  return [`*Caja Familiar Janery* · Solicitud de crédito`, '',
    `Hola ${primerNombre(titular)}, registramos su solicitud de ${tipo} por *${USD.format(importe)}*.`, '',
    'La revisan presidencia, tesorería y el comité de crédito. Le avisaremos cuando se decida.'].join('\n');
}

/** Categoría «Avisos de trámites»: le abrimos un ahorro. */
export function avisoAhorroAbierto(titular: string, nombreAhorro: string, codigo: string, plazoFijo: boolean, importe: number): string {
  return [`*Caja Familiar Janery* · Ahorro ${codigo}`, '',
    plazoFijo
      ? `Hola ${primerNombre(titular)}, abrimos su plazo fijo «${nombreAhorro}» con *${USD.format(importe)}* de su cuenta principal.`
      : `Hola ${primerNombre(titular)}, abrimos su ahorro «${nombreAhorro}». Puede depositar en él cuando quiera.`,
    '', 'Lo ve en Janery, en «Ahorros».'].join('\n');
}

const FECHA_CORTA = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-EC', { day: 'numeric', month: 'long' });
const MES = (periodo: string) => new Date(`${periodo}-15T12:00:00`).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });

/** Categoría «Recordatorios»: su letra vence pronto, o ya venció y corre la mora. */
export function recordatorioLetra(l: { titular: string; codigo: string; letra: number; vencimiento: string; debe: number;
  diasAtraso: number; letrasVencidas: number }): string {
  const nombre = primerNombre(l.titular);
  const cabecera = `*Caja Familiar Janery* · Crédito ${l.codigo}`;
  if (l.letrasVencidas > 0) {
    const cuantas = l.letrasVencidas === 1 ? `su letra ${l.letra} venció el ${FECHA_CORTA(l.vencimiento)}` : `tiene ${l.letrasVencidas} letras vencidas, desde el ${FECHA_CORTA(l.vencimiento)}`;
    return [cabecera, '', `Hola ${nombre}, le recordamos que ${cuantas}.`,
      `Con la mora, hoy debe *${USD.format(l.debe)}*, y la mora sube cada día.`, '',
      'Puede pagar en la ventanilla o por transferencia desde Janery, en «Pagar».'].join('\n');
  }
  return [cabecera, '', `Hola ${nombre}, le recordamos que su letra ${l.letra} vence el ${FECHA_CORTA(l.vencimiento)}: *${USD.format(l.debe)}*.`, '',
    'Puede pagar en la ventanilla o por transferencia desde Janery, en «Pagar». Si ya pagó, no tome en cuenta este mensaje.'].join('\n');
}

/** Categoría «Recordatorios»: aportes mensuales de socio sin pagar. */
export function recordatorioAporte(a: { titular: string; meses: string[]; total: number }): string {
  const meses = a.meses.length === 1 ? `de ${MES(a.meses[0])}` : `de ${a.meses.length} meses (desde ${MES(a.meses[0])})`;
  return [`*Caja Familiar Janery* · Aporte mensual`, '',
    `Hola ${primerNombre(a.titular)}, le recordamos su aporte mensual de socio ${meses}: *${USD.format(a.total)}*.`, '',
    'Puede pagarlo en la ventanilla o desde Janery, en «Pagar». Si ya pagó, no tome en cuenta este mensaje.'].join('\n');
}

/** Categoría «Informes»: su estado de cuenta de hoy, con lo que tiene y lo que debe. */
export function estadoDeCuenta(f: {
  persona: { nombre: string; numeroCuenta: string };
  saldoCuenta: number;
  ahorros: { nombre: string; saldo: number }[];
  opciones: { creditos: { codigo: string; proximaLetra: number | null; valorLetra: number | null; totalPendiente: number }[] };
}): string {
  const hoy = new Date().toLocaleDateString('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' });
  const ahorros = f.ahorros.map((a) => `• Ahorro «${a.nombre}»: ${USD.format(a.saldo)}`);
  const creditos = f.opciones.creditos.map((c) => `• Crédito ${c.codigo}: debe ${USD.format(c.totalPendiente)}`
    + (c.proximaLetra ? `; próxima letra ${USD.format(c.proximaLetra)}` : ''));
  return [
    `*Caja Familiar Janery* · Estado de cuenta al ${hoy}`, '',
    `Hola ${primerNombre(f.persona.nombre)}, este es su resumen:`, '',
    `*Lo que tiene*`, `• Cuenta principal ${f.persona.numeroCuenta}: ${USD.format(f.saldoCuenta)}`, ...ahorros,
    ...(creditos.length ? ['', '*Lo que debe*', ...creditos] : ['', 'No tiene créditos pendientes.']),
    '', 'El detalle está en Janery. Si algo no coincide, escríbanos por aquí.',
  ].join('\n');
}
