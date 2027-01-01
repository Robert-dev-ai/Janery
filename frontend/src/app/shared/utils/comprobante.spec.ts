import { prepararComprobante } from './comprobante';

describe('prepararComprobante', () => {
  async function foto(tipo: string): Promise<Blob> {
    const lienzo = document.createElement('canvas');
    lienzo.width = 3000;
    lienzo.height = 1500;
    return new Promise((listo) => lienzo.toBlob((b) => listo(b!), tipo));
  }

  it('deja igual un PDF y una foto que el servidor ya admite', async () => {
    const pdf = new File(['%PDF-'], 'recibo.PDF');
    const jpg = new File([await foto('image/jpeg')], 'a.jpg', { type: 'image/jpeg' });
    expect(await prepararComprobante(pdf)).toBe(pdf);
    expect(await prepararComprobante(jpg)).toBe(jpg);
  });

  it('pasa a JPG, reducida, una foto en otro formato', async () => {
    const r = await prepararComprobante(new File([await foto('image/png')], 'IMG_1.heic', { type: 'image/heic' }));
    expect([r.name, r.type]).toEqual(['IMG_1.jpg', 'image/jpeg']);
    const imagen = await createImageBitmap(r);
    expect([imagen.width, imagen.height]).toEqual([2400, 1200]);
  });

  it('reduce una foto de más de 10 MB en lugar de rechazarla', async () => {
    const pesada = new File([await foto('image/png'), new Uint8Array(10 * 1024 * 1024)], 'grande.png', { type: 'image/png' });
    expect((await prepararComprobante(pesada)).size).toBeLessThan(1024 * 1024);
  });

  it('explica por qué no sirve un archivo', async () => {
    await expectAsync(prepararComprobante(new File(['x'], 'hoja.xlsx'))).toBeRejectedWithError('El comprobante debe ser una foto o un PDF.');
    await expectAsync(prepararComprobante(new File(['x'], 'rota.heic', { type: 'image/heic' }))).toBeRejectedWithError(/No se pudo leer esa foto/);
    await expectAsync(prepararComprobante(new File([new Uint8Array(11 * 1024 * 1024)], 'a.pdf', { type: 'application/pdf' }))).toBeRejectedWithError(/más de 10 MB/);
  });
});
