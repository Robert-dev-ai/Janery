import { COPOS_POR_TOQUE, coposPermitidos } from './nieve';

describe('Nieve', () => {
  it('cada toque agrega 3 copos y nunca hay más de 9 adicionales a la vez', () => {
    let adicionales = 0;
    const agregados = Array.from({ length: 20 }, () => {
      const n = coposPermitidos(adicionales, COPOS_POR_TOQUE);
      adicionales += n;
      return n;
    });
    expect(agregados.slice(0, 4)).toEqual([3, 3, 3, 0]);
    expect(adicionales).toBe(9);
  });
});
