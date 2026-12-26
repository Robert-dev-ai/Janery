import { pagosEmergente } from './elegir-meses';

describe('Emergente por meses', () => {
  it('cobra los cargos cada mes y el capital en el último', () => {
    expect(pagosEmergente(100, 3, 3.5, 0.25)).toEqual([3.75, 3.75, 103.75]);
    expect(pagosEmergente(100, 1, 3.5, 0.25)).toEqual([103.75]);
  });

  it('redondea cada cargo al centavo, como el servidor', () => {
    expect(pagosEmergente(130, 2, 3.5, 0.25)).toEqual([4.88, 134.88]);
  });
});
