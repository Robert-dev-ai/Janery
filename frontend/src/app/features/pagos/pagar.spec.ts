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

describe('Pagar, y llegar con lo elegido desde otra pantalla', () => {
  let banco: RouterTestingHarness;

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
    banco = await RouterTestingHarness.create('/');
    await TestBed.inject(Router).navigateByUrl(ruta, { state });
    banco.detectChanges();
    await banco.fixture.whenStable();
    banco.detectChanges();
    return banco.routeNativeElement!;
  }

  const filas = (e: HTMLElement) => [...e.querySelectorAll('dialog .fila-pago')].map((f) => f.textContent!.replace(/\s+/g, ' ').trim());
  const boton = (e: HTMLElement, selector: string) => e.querySelector<HTMLButtonElement>(selector)!;

  it('Pagar lo trae ya en la ventana de pago', async () => {
    expect(filas(await abrir('/pagar'))).toEqual(['Ahorro «Viaje»$20.00 Quitar']);
  });

  it('Pagar trae la letra de un crédito y, con saldo ya elegido, solo falta pulsar Pagar', async () => {
    const e = await abrir('/pagar', { concepto: 'C:3', importe: 30, medio: 'AHORRO:7' });
    expect(filas(e)).toEqual(['Crédito a letras CL-3$30.00 Quitar']);
    expect(boton(e, '.boton-pagar').textContent).toContain('Pagar $30.00');
    expect(boton(e, '.boton-pagar').disabled).toBeFalse();
  });

  it('Pagar trae los meses elegidos, sin los ya pagados', async () => {
    const e = await abrir('/pagar', { concepto: 'APORTE_OBLIGATORIO', periodos: ['2027-01', '2027-02'] });
    expect(filas(e)).toEqual(['Aporte mensual: Feb$2.50 Quitar']);
  });

  it('un toque agrega la letra y el mes que sigue, y se pagan juntos con el saldo sin más preguntas', async () => {
    const e = await abrir('/pagar', {});
    const api = TestBed.inject(ApiService);
    const pagar = spyOn(api, 'pagarConSaldo').and.returnValue(of({}) as never);
    boton(e, '[aria-label="Agregar Crédito a letras normal"]').click();
    boton(e, '[aria-label="Agregar Aporte mensual"]').click();
    banco.detectChanges();
    expect(e.querySelector('.barra-pago')!.textContent).toContain('2 pagos$32.50');
    boton(e, '.barra-pago button').click();
    banco.detectChanges();

    // Sin elegir con qué se paga no se puede; la cuenta (10) no alcanza y el ahorro (50) sí.
    expect(boton(e, '.boton-pagar').disabled).toBeTrue();
    const medios = [...e.querySelectorAll<HTMLInputElement>('dialog input[type=radio]')];
    expect(medios.map((m) => [m.value, m.disabled])).toEqual([['CUENTA', true], ['AHORRO:7', false], ['TRANSFERENCIA', false], ['MIXTO', false]]);
    medios[1].click();
    banco.detectChanges();
    boton(e, '.boton-pagar').click();
    banco.detectChanges();
    expect(pagar).toHaveBeenCalledOnceWith([
      { usuarioId: 1, tipo: 'CUOTA_CREDITO', referenciaId: 3, importe: 30 }, { usuarioId: 1, tipo: 'APORTE_OBLIGATORIO', periodos: ['2027-02'] },
    ], 'AHORRO', 7, jasmine.any(String));
    expect(e.querySelector('dialog')!.textContent).toContain('Pagado con su ahorro «Viaje».');
    expect(e.querySelector('.barra-pago')).toBeNull();
  });

  it('completa con el saldo y el resto por transferencia, con los meses enteros', async () => {
    const e = await abrir('/pagar', { concepto: 'C:3', importe: 30 });
    boton(e, 'dialog [aria-label=Cerrar]').click();
    await new Promise((listo) => setTimeout(listo, 50));
    banco.detectChanges();
    boton(e, '[aria-label="Agregar Aporte mensual"]').click();
    boton(e, '.barra-pago button').click();
    banco.detectChanges();
    e.querySelector<HTMLInputElement>('dialog input[value=MIXTO]')!.click();
    banco.detectChanges();
    await banco.fixture.whenStable();
    // Propone todo el saldo de la cuenta (10): un mes de 2.50 y 7.50 de la letra; quedan 22.50 por transferencia.
    expect(e.querySelector<HTMLInputElement>('dialog [name=deSaldo]')!.value).toBe('10');
    expect(e.querySelector('dialog')!.textContent).toContain('Comprobante de $22.50');
    expect(boton(e, '.boton-pagar').disabled).toBeTrue();
    const archivo = e.querySelector<HTMLInputElement>('dialog input[type=file]')!;
    const datos = new DataTransfer();
    datos.items.add(new File(['x'], 'c.pdf', { type: 'application/pdf' }));
    archivo.files = datos.files;
    archivo.dispatchEvent(new Event('change'));
    await new Promise((listo) => setTimeout(listo));
    banco.detectChanges();
    const enviar = spyOn(TestBed.inject(ApiService), 'pagar').and.returnValue(of({ codigo: 'DP-9' }) as never);
    boton(e, '.boton-pagar').click();
    banco.detectChanges();
    const [porTransferencia, , , , saldo] = enviar.calls.mostRecent().args;
    expect(porTransferencia).toEqual([{ usuarioId: 1, tipo: 'CUOTA_CREDITO', referenciaId: 3, importe: 22.5 }]);
    expect(saldo).toEqual({ origen: 'CUENTA', ahorroId: null, destinos: [
      { usuarioId: 1, tipo: 'APORTE_OBLIGATORIO', periodos: ['2027-02'] }, { usuarioId: 1, tipo: 'CUOTA_CREDITO', referenciaId: 3, importe: 7.5 }] });
    expect(e.querySelector('dialog')!.textContent).toContain('Ya se pagaron $10.00 con su cuenta principal');
  });

  it('volver a elegir algo de la lista cambia su importe, sin repetirlo ni pasar de lo que debe', async () => {
    const e = await abrir('/pagar', {});
    boton(e, '[aria-label="Agregar Crédito a letras normal"]').click();
    banco.detectChanges();
    boton(e, '[aria-label="Cambiar Crédito a letras normal"]').click();
    const escribir = async (valor: string) => {
      banco.detectChanges();
      await banco.fixture.whenStable();
      const campo = e.querySelector<HTMLInputElement>('dialog [name=importe]')!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      banco.detectChanges();
    };
    await escribir('91');
    expect(boton(e, 'dialog [type=submit]').disabled).toBeTrue();
    await escribir('45');
    boton(e, 'dialog [type=submit]').click();
    banco.detectChanges();
    expect(e.querySelector('.barra-pago')!.textContent).toContain('1 pago$45.00');
  });

  it('un depósito no se paga con la misma cuenta a la que va, y por transferencia exige el comprobante', async () => {
    const e = await abrir('/pagar', { concepto: 'A:7', importe: 5, medio: 'TRANSFERENCIA' });
    expect([...e.querySelectorAll<HTMLInputElement>('dialog input[type=radio]')].map((m) => m.value)).toEqual(['CUENTA', 'TRANSFERENCIA', 'MIXTO']);
    expect(boton(e, '.boton-pagar').disabled).toBeTrue();
    const archivo = e.querySelector<HTMLInputElement>('dialog input[type=file]')!;
    const datos = new DataTransfer();
    datos.items.add(new File(['x'], 'comprobante.pdf', { type: 'application/pdf' }));
    archivo.files = datos.files;
    archivo.dispatchEvent(new Event('change'));
    await new Promise((listo) => setTimeout(listo));
    banco.detectChanges();
    expect(boton(e, '.boton-pagar').disabled).toBeFalse();
    const enviar = spyOn(TestBed.inject(ApiService), 'pagar').and.returnValue(of({ codigo: 'DP-9' }) as never);
    boton(e, '.boton-pagar').click();
    banco.detectChanges();
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(e.querySelector('dialog')!.textContent).toContain('Su pago DP-9 se aplicará cuando tesorería confirme');
  });

  it('Retirar dinero lo trae ya elegido', async () => {
    const e = await abrir('/retiros');
    expect(e.querySelector<HTMLSelectElement>('select[name=origen]')!.value).toBe('AHORRO:7');
    expect(e.querySelector<HTMLInputElement>('input[name=importe]')!.value).toBe('20');
  });
});
