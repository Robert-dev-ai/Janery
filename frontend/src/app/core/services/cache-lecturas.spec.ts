import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { AuthService, Yo } from '../auth/auth';
import { cacheInterceptor, CacheLecturas } from './cache-lecturas';

describe('cacheInterceptor', () => {
  const yo: Yo = { id: 1, correo: 'a@b.c', cargos: [], permisos: [], tienePerfil: true, estadoCuenta: 'ACTIVA', esSocio: true, nombre: 'Ana', tieneFoto: false, debeCambiarContrasena: false };
  const tesoreria = `${environment.apiBaseUrl}/tesoreria`;
  let http: HttpClient;
  let servidor: HttpTestingController;
  let cache: CacheLecturas;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([cacheInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpClient);
    servidor = TestBed.inject(HttpTestingController);
    cache = TestBed.inject(CacheLecturas);
    TestBed.inject(AuthService).yo.set(yo);
    cache.activar();
  });

  afterEach(() => servidor.verify());

  /** Pide la ruta y devuelve lo que va recibiendo la pantalla. */
  function pedir(url = tesoreria, params: Record<string, string> = {}): unknown[] {
    const recibido: unknown[] = [];
    http.get(url, { params }).subscribe((d) => recibido.push(d));
    return recibido;
  }

  function guardar(): void {
    pedir();
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
  }

  it('muestra lo guardado al instante, vuelve a pedirlo y entrega lo nuevo', () => {
    guardar();
    const recibido = pedir();
    expect(recibido).toEqual([{ saldo: 10 }]);
    servidor.expectOne(tesoreria).flush({ saldo: 25 });
    expect(recibido).toEqual([{ saldo: 10 }, { saldo: 25 }]);
  });

  it('si no cambió, la pantalla no se actualiza dos veces; y no puede alterar lo guardado', () => {
    guardar();
    const recibido = pedir();
    (recibido[0] as { saldo: number }).saldo = 999;
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
    expect(recibido.length).toBe(1);
    expect(pedir()).toEqual([{ saldo: 10 }]);
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
  });

  it('una operación, aunque falle, borra lo guardado antes de que la pantalla vuelva a pedir', () => {
    const cobros = `${environment.apiBaseUrl}/ventanilla/cobros`;
    for (const status of [200, 500]) {
      guardar();
      let recibido: unknown[] = [];
      const despues = () => (recibido = pedir());
      http.post(cobros, {}).subscribe({ next: despues, error: despues });
      servidor.expectOne(cobros).flush({}, { status, statusText: 'x' });
      expect(recibido).toEqual([]);
      servidor.expectOne(tesoreria).flush({ saldo: 30 });
      expect(recibido).toEqual([{ saldo: 30 }]);
    }
  });

  it('anotar la visita no borra lo guardado', () => {
    const visitas = `${environment.apiBaseUrl}/uso/visitas`;
    guardar();
    http.post(visitas, {}).subscribe();
    servidor.expectOne(visitas).flush(null);
    expect(pedir()).toEqual([{ saldo: 10 }]);
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
  });

  it('una respuesta pedida antes de un cambio no se guarda', () => {
    pedir();
    cache.vaciar();
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
    expect(pedir()).toEqual([]);
    servidor.expectOne(tesoreria).flush({ saldo: 20 });
  });

  it('con otra persona, o tras cortarse la conexión en vivo, espera al servidor', () => {
    guardar();
    TestBed.inject(AuthService).yo.set({ ...yo, id: 2 });
    expect(pedir()).toEqual([]);
    servidor.expectOne(tesoreria).flush({ saldo: 1 });

    TestBed.inject(AuthService).yo.set(yo);
    cache.desactivar();
    expect(pedir()).toEqual([]);
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
    // Sin conexión tampoco se guardó.
    cache.activar();
    expect(pedir()).toEqual([]);
    servidor.expectOne(tesoreria).flush({ saldo: 10 });
  });

  it('la hoja del libro diario también se muestra al instante al volver a ella', () => {
    const hoja = `${environment.apiBaseUrl}/admin/contabilidad/diario/hoja`;
    pedir(hoja);
    servidor.expectOne(hoja).flush({ filas: [] });
    expect(pedir(hoja)).toEqual([{ filas: [] }]);
    servidor.expectOne(hoja).flush({ filas: [] });
  });

  it('la ventanilla, las aprobaciones, los formularios y las búsquedas siempre esperan al servidor', () => {
    const casos: [string, Record<string, string>][] = [
      ['/ventanilla/personas/7', {}],
      ['/pagos/opciones/me', {}],
      ['/admin/creditos', {}],
      ['/admin/solicitudes-retiro', {}],
      ['/personas/me', {}],
      ['/admin/personas', { buscar: 'ana' }],
    ];
    for (const [ruta, params] of casos) {
      const url = environment.apiBaseUrl + ruta;
      pedir(url, params);
      servidor.expectOne((r) => r.url === url).flush({ a: 1 });
      expect(pedir(url, params)).withContext(ruta).toEqual([]);
      servidor.expectOne((r) => r.url === url).flush({ a: 1 });
    }
  });
});
