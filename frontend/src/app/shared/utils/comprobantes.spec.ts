import { SolicitudDeposito, SolicitudRetiro } from '../../core/services/api';
import { comprobanteDeposito, comprobanteRetiro } from './comprobantes';
import { avisoRechazo } from './whatsapp';

describe('comprobantes', () => {
  const retiro: SolicitudRetiro = {
    id: 3, numeroCuenta: 'JAN-000004', titular: 'Guachala Lesly', importe: 350, medio: 'TRANSFERENCIA',
    banco: { banco: 'Produbanco', tipoCuenta: 'AHORROS', numeroCuenta: '123', titularCuenta: 'Lesly' }, estado: 'ENTREGADA',
    motivo: null, referencia: null, fecha: '2026-12-06T15:00:00Z', resueltaEn: '2026-12-06T16:00:00Z', costo: 0.5, codigo: 'RT-00003',
    telefono: '+593 991234567',
  };

  it('el retiro es un comprobante de retiro, con lo que recibió y el costo de la transferencia', () => {
    const c = comprobanteRetiro(retiro);
    expect(c.datos.titulo).toBe('Comprobante de retiro');
    expect(c.datos.etiquetaPersona).toBe('Recibió');
    expect(c.datos.forma).toBe('Transferencia a Produbanco');
    expect(c.datos.total).toBe(350);
    expect(c.texto).toContain('Hola Lesly, le entregamos *$350.00*');
    expect(c.texto).toContain('($0.50)');
  });

  it('un pago lleva cada cosa pagada; un depósito, que ya está en su cuenta', () => {
    const base: SolicitudDeposito = {
      id: 12, numeroCuenta: 'JAN-000004', titular: 'Guachala Lesly', importe: 40.5, medio: 'TRANSFERENCIA', referencia: null,
      estado: 'CONFIRMADA', motivo: null, fecha: '2026-12-06T15:00:00Z', resueltaEn: null, codigo: 'DP-00012', comprobantes: 1,
      pago: true, destinos: [{ descripcion: 'Crédito CL-00009', importe: 38 }, { descripcion: 'Aporte mensual', importe: 2.5 }],
      telefono: null,
    };
    const pago = comprobanteDeposito(base);
    expect(pago.datos.titulo).toBe('Recibo de pago');
    expect(pago.datos.lineas.length).toBe(2);
    expect(pago.texto).toContain('• Aporte mensual: $2.50');

    const deposito = comprobanteDeposito({ ...base, pago: false, destinos: [] });
    expect(deposito.datos.titulo).toBe('Comprobante de depósito');
    expect(deposito.datos.etiquetaPersona).toBe('Depositó');
    expect(deposito.texto).toContain('Ya está en su cuenta principal');
  });

  it('el aviso de rechazo dice qué fue y por qué', () => {
    const texto = avisoRechazo('Guachala Lesly', 'depósito', 'DP-00013', 20, 'No llegó la transferencia');
    expect(texto).toContain('Depósito DP-00013');
    expect(texto).toContain('no pudimos aceptar su depósito de *$20.00*');
    expect(texto).toContain('Motivo: No llegó la transferencia');
  });
});
