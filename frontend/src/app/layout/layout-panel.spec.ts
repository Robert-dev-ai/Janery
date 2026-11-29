import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';

import { AuthService, Yo } from '../core/auth/auth';
import { LayoutPanel } from './layout-panel';

describe('LayoutPanel', () => {
  function enlaceDelLogo(experiencia: 'admin' | 'portal', yo: Partial<Yo>): string | null {
    TestBed.configureTestingModule({
      imports: [LayoutPanel],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { experiencia } } } },
      ],
    });
    TestBed.inject(AuthService).yo.set({ permisos: [], cargos: [], estadoCuenta: 'ACTIVA', esSocio: false, ...yo } as unknown as Yo);
    const fixture = TestBed.createComponent(LayoutPanel);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.lateral-marca')!.getAttribute('href');
  }

  it('el logo lleva al inicio del panel abierto', () => {
    expect(enlaceDelLogo('admin', { permisos: ['CONSULTAR_CAJA'] })).toBe('/admin/panel');
  });

  it('en el panel personal lleva al resumen, aunque la persona tenga permisos', () => {
    expect(enlaceDelLogo('portal', { permisos: ['CONSULTAR_CAJA'] })).toBe('/app/inicio');
  });

  it('sin cuenta activa lleva a activarla', () => {
    expect(enlaceDelLogo('portal', { estadoCuenta: 'PENDIENTE' } as unknown as Partial<Yo>)).toBe('/activar-cuenta');
  });
});
