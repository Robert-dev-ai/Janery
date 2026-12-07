import { dibujarRecibo, reciboPdf } from './recibo';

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

describe('comprobante en PDF', () => {
  it('es un PDF válido: cada entrada del índice apunta a su objeto', async () => {
    const pdf = await reciboPdf({
      codigo: 'RT-00003', fecha: new Date(), pagador: 'Guachala Lesly', forma: 'Efectivo', total: 350,
      lineas: [{ descripcion: 'Retiro de su cuenta principal', importe: 350, detalles: [] }],
      titulo: 'Comprobante de retiro', etiquetaPersona: 'Recibió', pie: 'Gracias por su confianza',
    });
    expect(pdf.type).toBe('application/pdf');
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    const texto = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    expect(texto.startsWith('%PDF-1.4')).toBeTrue();
    expect(texto.trimEnd().endsWith('%%EOF')).toBeTrue();
    const inicioXref = Number(/startxref\n(\d+)/.exec(texto)![1]);
    expect(texto.slice(inicioXref, inicioXref + 4)).toBe('xref');
    const entradas = texto.slice(inicioXref).split('\n').slice(3, 8);
    entradas.forEach((e, i) => expect(texto.slice(Number(e.slice(0, 10)), Number(e.slice(0, 10)) + 8)).toBe(`${i + 1} 0 obj\n`));
  });
});
