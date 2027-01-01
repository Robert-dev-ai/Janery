import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { Retiros } from '../cuenta/retiros';
import { Pagar } from './pagar';

@Component({ template: '' })
class Vacio {}

describe('Llegar desde Ahorros o Créditos con lo elegido', () => {
  async function abrir(ruta: string, state: object = { concepto: 'A:7', ahorro: 7, importe: 20 }): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        provideRouter([{ path: 'pagar', component: Pagar }, { path: 'retiros', component: Retiros }, { path: '', component: Vacio }])],
    });
    const api = TestBed.inject(ApiService);
    spyOn(api, 'misAhorros').and.returnValue(of([{ id: 7, nombre: 'Viaje', tipo: 'NORMAL', estado: 'ACTIVA', saldo: 50 }]) as never);
    spyOn(api, 'miCuenta').and.returnValue(of({ saldoDisponible: 10 }) as never);
    spyOn(api, 'misDepositos').and.returnValue(of([]));
    spyOn(api, 'misRetiros').and.returnValue(of([]));
    spyOn(api, 'opcionesPago').and.returnValue(of({ usuarioId: 1, nombre: 'Ana', socio: true, aporteMensual: 2.5, aporteCajaChica: 2.5, creditos: [{ id: 3, codigo: 'CL-3', familia: 'LETRAS', modalidad: 'NORMAL', proximaLetra: 30, totalPendiente: 90 }], ahorros: [{ id: 7, codigo: 'AH-7', nombre: 'Viaje' }], meses: [{ periodo: '2027-01', obligatorioPagado: true, cajaChicaPagado: false }, { periodo: '2027-02', obligatorioPagado: false, cajaChicaPagado: false }] }) as never);
    const banco = await RouterTestingHarness.create('/');
    await TestBed.inject(Router).navigateByUrl(ruta, { state });
    banco.detectChanges();
    await banco.fixture.whenStable();
    banco.detectChanges();
    return banco.routeNativeElement!;
  }

  it('Pagar lo trae ya en la lista', async () => {
    const filas = (await abrir('/pagar')).querySelectorAll('tbody tr');
    expect(filas.length).toBe(1);
    expect(filas[0].textContent).toContain('Ahorro «Viaje»');
    expect(filas[0].textContent).toContain('$20.00');
  });

  it('Pagar trae también la letra de un crédito', async () => {
    const pantalla = await abrir('/pagar', { concepto: 'C:3', importe: 30, medio: 'AHORRO:7' });
    const filas = pantalla.querySelectorAll('tbody tr');
    expect(filas.length).toBe(1);
    expect(filas[0].textContent).toContain('Crédito CL-3');
    expect(filas[0].textContent).toContain('$30.00');
    // Con saldo ya elegido, solo falta pulsar Pagar.
    expect(pantalla.querySelector<HTMLSelectElement>('select[name=medio]')!.value).toBe('AHORRO:7');
    expect([...pantalla.querySelectorAll('button')].find((b) => b.textContent!.includes('Pagar $30.00'))!.disabled).toBeFalse();
  });

  it('Pagar trae los meses elegidos, sin los ya pagados', async () => {
    const filas = (await abrir('/pagar', { concepto: 'APORTE_OBLIGATORIO', periodos: ['2027-01', '2027-02'] })).querySelectorAll('tbody tr');
    expect(filas.length).toBe(1);
    expect(filas[0].textContent).toContain('Aporte mensual: Feb');
    expect(filas[0].textContent).toContain('$2.50');
  });

  it('Retirar dinero lo trae ya elegido', async () => {
    const e = await abrir('/retiros');
    expect(e.querySelector<HTMLSelectElement>('select[name=origen]')!.value).toBe('AHORRO:7');
    expect(e.querySelector<HTMLInputElement>('input[name=importe]')!.value).toBe('20');
  });
});
