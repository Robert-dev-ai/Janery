import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';

import { AuthService, Yo } from './auth';
import { autenticadoGuard, contrasenaTemporalGuard, cuentaActivaGuard, permisoGuard, personalGuard, socioGuard } from './guards';

describe('guards', () => {
  const yoBase: Yo = { id: 1, correo: 'a@b.c', cargos: [], permisos: [], tienePerfil: true, estadoCuenta: 'ACTIVA', esSocio: false, nombre: 'Ana', tieneFoto: false, debeCambiarContrasena: false };

  function ejecutar(guard: typeof autenticadoGuard) {
    return TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  function rutaDe(resultado: unknown): string {
    return TestBed.inject(Router).serializeUrl(resultado as UrlTree);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
  });

  it('sin sesión redirige a iniciar sesión', () => {
    expect(rutaDe(ejecutar(autenticadoGuard))).toBe('/iniciar-sesion');
    expect(rutaDe(ejecutar(permisoGuard('X')))).toBe('/iniciar-sesion');
  });

  it('sin cuenta activa redirige a activar la cuenta', () => {
    TestBed.inject(AuthService).yo.set({ ...yoBase, estadoCuenta: 'PENDIENTE_PAGO' });
    expect(rutaDe(ejecutar(cuentaActivaGuard))).toBe('/activar-cuenta');
  });

  it('con cuenta activa permite el panel', () => {
    TestBed.inject(AuthService).yo.set(yoBase);
    expect(ejecutar(cuentaActivaGuard)).toBeTrue();
  });

  it('exige el permiso indicado', () => {
    TestBed.inject(AuthService).yo.set({ ...yoBase, permisos: ['ADMIN_PARAMETROS'] });
    expect(ejecutar(permisoGuard('ADMIN_PARAMETROS'))).toBeTrue();
    expect(rutaDe(ejecutar(permisoGuard('CONSULTAR_AUDITORIA')))).toBe('/app/inicio');
    TestBed.inject(AuthService).yo.set(yoBase);
    expect(rutaDe(ejecutar(permisoGuard('CONSULTAR_AUDITORIA')))).toBe('/app/inicio');
  });

  it('el área general es solo para socios, aunque se tenga un cargo con permisos', () => {
    TestBed.inject(AuthService).yo.set({ ...yoBase, permisos: ['CONSULTAR_CAJA'] });
    expect(rutaDe(ejecutar(socioGuard))).toBe('/app/inicio');
    TestBed.inject(AuthService).yo.set({ ...yoBase, esSocio: true });
    expect(ejecutar(socioGuard)).toBeTrue();
  });

  it('el personal con cuenta activa empieza en el resumen; sin ella, en el panel', () => {
    const auth = TestBed.inject(AuthService);
    auth.yo.set({ ...yoBase, permisos: ['GESTIONAR_CUENTAS'] });
    expect(auth.rutaInicial()).toBe('/app/inicio');
    auth.yo.set({ ...yoBase, permisos: ['GESTIONAR_CUENTAS'], estadoCuenta: 'PENDIENTE_PAGO' });
    expect(auth.rutaInicial()).toBe('/admin/panel');
    auth.yo.set({ ...yoBase, estadoCuenta: 'PENDIENTE_PAGO' });
    expect(auth.rutaInicial()).toBe('/activar-cuenta');
  });

  it('el panel de gestión exige algún permiso', () => {
    TestBed.inject(AuthService).yo.set(yoBase);
    expect(rutaDe(ejecutar(personalGuard))).toBe('/app/inicio');
    TestBed.inject(AuthService).yo.set({ ...yoBase, permisos: ['CONSULTAR_CAJA'] });
    expect(ejecutar(personalGuard)).toBeTrue();
  });

  it('con una contraseña temporal solo deja ir a cambiarla', () => {
    TestBed.inject(AuthService).yo.set({ ...yoBase, debeCambiarContrasena: true });
    const ir = (url: string) => TestBed.runInInjectionContext(() =>
      contrasenaTemporalGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
    expect(rutaDe(ir('/app/inicio'))).toBe('/configuracion/contrasena');
    expect(rutaDe(ir('/admin/panel'))).toBe('/configuracion/contrasena');
    expect(ir('/configuracion/contrasena')).toBeTrue();
  });

  it('sin contraseña temporal no interviene', () => {
    TestBed.inject(AuthService).yo.set(yoBase);
    expect(TestBed.runInInjectionContext(() =>
      contrasenaTemporalGuard({} as ActivatedRouteSnapshot, { url: '/app/inicio' } as RouterStateSnapshot))).toBeTrue();
  });
});
