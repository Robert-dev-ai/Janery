import { dibujarRecibo } from './recibo';

describe('recibo', () => {
  it('dibuja una imagen PNG con el cobro, aunque tenga muchas líneas', async () => {
    const lineas = Array.from({ length: 6 }, (_, i) => ({
      descripcion: `Crédito CL-0000${i} de una persona con un nombre bastante largo para partir la línea`,
      importe: 38,
      detalles: [`Letra ${i + 1}: capital 27.77 · interés 8.33 · desgravamen 1.25 · ahorro letras 0.65`],
    }));
    const imagen = await dibujarRecibo({ codigo: 'DP-00012', fecha: new Date(), pagador: 'Guachala Lesly', forma: 'Efectivo', lineas, total: 228 });
    expect(imagen.type).toBe('image/png');
    expect(imagen.size).toBeGreaterThan(1000);
  });
});
