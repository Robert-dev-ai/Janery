import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService, Yo } from '../core/auth/auth';
import { AvisosPendientes } from './avisos-pendientes';

describe('AvisosPendientes', () => {
  function crear(yo: Partial<Yo>) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    TestBed.inject(AuthService).yo.set({ permisos: [], cargos: [], estadoCuenta: 'ACTIVA', ...yo } as unknown as Yo);
    const fixture = TestBed.createComponent(AvisosPendientes);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/pendientes/me')).flush({ letrasAtrasadas: 1, retiros: 0, depositos: 0 });
    return { fixture, http, elemento: fixture.nativeElement as HTMLElement };
  }

  it('con un cargo junta lo personal y lo del cargo en dos secciones, y suma las dos', () => {
    const { fixture, http, elemento } = crear({ cargos: ['TESORERIA'], permisos: ['GESTIONAR_CUENTAS'] });
    http.expectOne((r) => r.url.endsWith('/pendientes/gestion'))
      .flush({ aperturas: 0, cierres: 0, retiros: 2, depositos: 3, creditos: 0, cupos: 0 });
    elemento.querySelector('button')!.click();
    fixture.detectChanges();
    expect(elemento.querySelector('.contador')!.textContent).toBe('6');
    const secciones = [...elemento.querySelectorAll('[role=group]')];
    expect(secciones.map((s) => s.getAttribute('aria-label'))).toEqual(['Personales', 'De mis cargos']);
    expect(secciones[0].textContent).toContain('1 · Letras atrasadas');
    expect(secciones[1].textContent).toContain('2 · Retiros por entregar');
    expect(secciones[1].textContent).toContain('3 · Depósitos por confirmar');
  });

  it('sin cargos solo ve lo personal y no pide lo de gestión', () => {
    const { fixture, http, elemento } = crear({});
    http.expectNone((r) => r.url.endsWith('/pendientes/gestion'));
    elemento.querySelector('button')!.click();
    fixture.detectChanges();
    expect(elemento.querySelectorAll('[role=group]').length).toBe(1);
  });
});
