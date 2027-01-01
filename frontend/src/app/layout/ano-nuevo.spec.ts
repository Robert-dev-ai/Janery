import { anoQueEmpieza, esTemporadaAnoNuevo, MAXIMO_FUEGOS, puedeLanzar } from './ano-nuevo';

describe('Año Nuevo', () => {
  it('se muestra solo del 26 de diciembre al 15 de enero', () => {
    expect(esTemporadaAnoNuevo(new Date(2026, 11, 25))).toBeFalse();
    expect(esTemporadaAnoNuevo(new Date(2026, 11, 26))).toBeTrue();
    expect(esTemporadaAnoNuevo(new Date(2027, 0, 1))).toBeTrue();
    expect(esTemporadaAnoNuevo(new Date(2027, 0, 15))).toBeTrue();
    expect(esTemporadaAnoNuevo(new Date(2027, 0, 16))).toBeFalse();
  });

  it('en diciembre celebra el año que viene y en enero el que empezó', () => {
    expect(anoQueEmpieza(new Date(2026, 11, 31))).toBe(2027);
    expect(anoQueEmpieza(new Date(2027, 0, 1))).toBe(2027);
  });

  it('nunca hay más de 3 fuegos a la vez, aunque se pulse muchas veces', () => {
    let encendidos = 0;
    for (let i = 0; i < 20; i++) {
      encendidos += puedeLanzar(encendidos) ? 1 : 0;
    }
    expect(encendidos).toBe(3);
    expect(MAXIMO_FUEGOS).toBe(3);
  });
});
