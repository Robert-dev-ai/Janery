import { recargarSiHayVersionNueva } from './version-nueva';

describe('recargarSiHayVersionNueva', () => {
  const falla = new TypeError('Failed to fetch dynamically imported module: https://x/chunk-A.js');

  beforeEach(() => sessionStorage.removeItem('janery.recarga'));
  afterAll(() => sessionStorage.removeItem('janery.recarga'));

  it('abre la página pedida con la versión nueva, sin recargar sin fin', () => {
    const abiertas: string[] = [];
    recargarSiHayVersionNueva({ error: falla, url: '/app/creditos' }, (u) => abiertas.push(u));
    recargarSiHayVersionNueva({ error: falla, url: '/app/creditos' }, (u) => abiertas.push(u));
    expect(abiertas).toEqual(['/app/creditos']);
  });

  it('otro error no recarga la página', () => {
    const abrir = jasmine.createSpy();
    recargarSiHayVersionNueva({ error: new Error('Cannot read properties of null'), url: '/app' }, abrir);
    expect(abrir).not.toHaveBeenCalled();
  });
});
