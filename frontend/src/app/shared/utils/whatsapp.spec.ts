import { avisoAhorroAbierto, avisoCredito, avisoSolicitudCredito, enlaceWhatsapp, estadoDeCuenta, primerNombre, recordatorioAporte, recordatorioLetra, textoRecibo } from './whatsapp';

describe('whatsapp', () => {
  it('arma el enlace con solo los dígitos del celular y el texto codificado', () => {
    expect(enlaceWhatsapp('+593 991234567', 'Hola & chao')).toBe('https://wa.me/593991234567?text=Hola%20%26%20chao');
    expect(enlaceWhatsapp('+593991234567', 'x')).toBe('https://wa.me/593991234567?text=x');
    // Un celular de Ecuador escrito con 0 también sirve.
    expect(enlaceWhatsapp('0991234567', 'x')).toBe('https://wa.me/593991234567?text=x');
  });

  it('sin celular válido no hay enlace', () => {
    expect(enlaceWhatsapp(null, 'x')).toBeNull();
    expect(enlaceWhatsapp('', 'x')).toBeNull();
    expect(enlaceWhatsapp('099', 'x')).toBeNull();
  });

  it('saluda por el nombre, que va después del apellido', () => {
    expect(primerNombre('Guachala Lesly')).toBe('Lesly');
    expect(primerNombre('Ana')).toBe('Ana');
  });

  it('el recibo lleva el código, el total, la forma de pago y cada concepto', () => {
    const texto = textoRecibo({
      codigo: 'DP-00012', fecha: new Date('2026-12-06T15:00:00Z'), pagador: 'Guachala Lesly', forma: 'Efectivo', total: 40.5,
      lineas: [{ descripcion: 'Crédito CL-00009', importe: 38, detalles: [] }, { descripcion: 'Aporte mensual', importe: 2.5, detalles: [] }],
    }, 'Lesly');
    expect(texto).toContain('Recibo DP-00012');
    expect(texto).toContain('Hola Lesly');
    expect(texto).toContain('*$40.50*');
    expect(texto).toContain('(efectivo)');
    expect(texto).toContain('• Crédito CL-00009: $38.00');
    expect(texto).toContain('• Aporte mensual: $2.50');
  });
});

describe('mensajes de avisos, recordatorios e informes', () => {
  it('recuerda una letra por vencer y una atrasada con su mora', () => {
    const base = { titular: 'Guachala Lesly', codigo: 'CL-00009', letra: 17, vencimiento: '2026-12-13', debe: 37.85, diasAtraso: 0, letrasVencidas: 0 };
    expect(recordatorioLetra(base)).toContain('su letra 17 vence el 13 de diciembre: *$37.85*');
    const atrasada = recordatorioLetra({ ...base, debe: 39.2, diasAtraso: 5, letrasVencidas: 1 });
    expect(atrasada).toContain('su letra 17 venció el 13 de diciembre');
    expect(atrasada).toContain('hoy debe *$39.20*');
    expect(recordatorioLetra({ ...base, letrasVencidas: 3 })).toContain('tiene 3 letras vencidas');
  });

  it('recuerda los aportes pendientes, uno o varios meses', () => {
    expect(recordatorioAporte({ titular: 'Ana Perugachi', meses: ['2026-12'], total: 2.5 })).toContain('de diciembre de 2026: *$2.50*');
    expect(recordatorioAporte({ titular: 'Ana Perugachi', meses: ['2026-11', '2026-12'], total: 5 })).toContain('de 2 meses');
  });

  it('avisa la decisión del crédito y lo registrado en la ventanilla', () => {
    const c = { titular: 'Guachala Lesly', codigo: 'CL-00020', importe: 500, estado: 'ACTIVO', motivoRechazo: null };
    expect(avisoCredito(c)).toContain('fue aprobado');
    expect(avisoCredito({ ...c, estado: 'RECHAZADO', motivoRechazo: 'Sin garante' })).toContain('Motivo: Sin garante');
    expect(avisoSolicitudCredito('Guachala Lesly', 'crédito a letras', 500)).toContain('solicitud de crédito a letras por *$500.00*');
    expect(avisoAhorroAbierto('Guachala Lesly', 'Para la casa', 'AH-00007', false, 0)).toContain('abrimos su ahorro «Para la casa»');
  });

  it('el estado de cuenta dice lo que tiene y lo que debe', () => {
    const texto = estadoDeCuenta({
      persona: { nombre: 'Guachala Lesly', numeroCuenta: 'JAN-000004' }, saldoCuenta: 26.14,
      ahorros: [{ nombre: 'Mi ahorro 1', saldo: 10 }],
      opciones: { creditos: [{ codigo: 'CL-00009', proximaLetra: 37.85, valorLetra: 38, totalPendiente: 759.85 }] },
    });
    expect(texto).toContain('• Cuenta principal JAN-000004: $26.14');
    expect(texto).toContain('• Ahorro «Mi ahorro 1»: $10.00');
    expect(texto).toContain('• Crédito CL-00009: debe $759.85; próxima letra $37.85');
  });
});
