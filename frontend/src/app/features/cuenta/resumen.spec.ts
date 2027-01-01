import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService, Yo } from '../../core/auth/auth';
import { ApiService } from '../../core/services/api';
import { Resumen } from './resumen';

describe('Resumen', () => {
  function crear(letrasAtrasadas: number, aportesAtrasados: number): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    TestBed.inject(AuthService).yo.set({ permisos: [], cargos: [], estadoCuenta: 'ACTIVA', esSocio: true } as unknown as Yo);
    const api = TestBed.inject(ApiService);
    const responder = (metodo: keyof ApiService, valor: unknown) => spyOn(api, metodo as never).and.returnValue(of(valor) as never);
    responder('miCuenta', { numero: 'JAN-00001', saldoDisponible: 50 });
    responder('miInteresPrincipal', null);
    responder('misCreditos', [{ id: 1, estado: 'ACTIVO', totalPendiente: 100, letrasAtrasadas, moraPendiente: letrasAtrasadas * 2 }]);
    responder('misAhorros', []);
    responder('misMovimientos', { contenido: [] });
    responder('miResumenSocio', { valorActual: 200, rendimientoMes: 1.5, aportesAtrasados });
    const fixture = TestBed.createComponent(Resumen);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).verify();
    return fixture.nativeElement as HTMLElement;
  }

  it('al día no muestra nada en rojo; el número va junto al título y el porcentaje, junto a Fondo personal', () => {
    const e = crear(0, 0);
    expect(e.querySelector('.indicador-alerta')).toBeNull();
    expect(e.querySelector('.titulo-cuenta')!.textContent).toContain('JAN-00001');
    expect(e.querySelector('.indicador-dato')!.textContent).toBe('+1.5 %');
    expect(e.querySelectorAll('.indicador-enlace').length).toBe(4);
  });

  it('avisa en su tarjeta de las letras y los aportes atrasados', () => {
    const alertas = [...crear(1, 2).querySelectorAll('.indicador-alerta')].map((a) => a.textContent);
    expect(alertas).toEqual(['1 letra atrasada · Mora $2.00', '2 aportes atrasados']);
  });
});
