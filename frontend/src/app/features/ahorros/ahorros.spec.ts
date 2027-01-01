import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { DialogoService } from '../../shared/components/dialogo';
import { Ahorros } from './ahorros';

describe('Ahorros', () => {
  let fixture: ComponentFixture<Ahorros>;
  let e: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const api = TestBed.inject(ApiService);
    const ahorro = { tipo: 'NORMAL', estado: 'ACTIVA', interesAcumulado: 0.5, interesDisponible: 0, proximaLiberacion: '2027-02-01' };
    spyOn(api, 'misAhorros').and.returnValue(of([
      { ...ahorro, id: 7, nombre: 'Viaje', codigo: 'AH-7', saldo: 50 }, { ...ahorro, id: 8, nombre: 'Casa', codigo: 'AH-8', saldo: 0 },
    ]) as never);
    spyOn(api, 'miCuenta').and.returnValue(of({ saldoDisponible: 10 }) as never);
    spyOn(api, 'misCreditos').and.returnValue(of([{ id: 3, codigo: 'CL-3', familia: 'LETRAS', modalidad: 'NORMAL', estado: 'ACTIVO', ahorroLetras: 0.5,
      cuotas: [{ numero: 1, vencimiento: '2027-01-15', ahorroLetras: 0.5 }, { numero: 2, vencimiento: '2027-02-15', ahorroLetras: 0.5 }], cuotasPagadas: [1] }]) as never);
    spyOn(api, 'productosAhorro').and.returnValue(of({ tasaNormal: 5, plazos: [{ meses: 3, tasaAnual: 6 }, { meses: 24, tasaAnual: 9 }] }));
    fixture = TestBed.createComponent(Ahorros);
    fixture.detectChanges();
    e = fixture.nativeElement as HTMLElement;
  });

  async function pulsar(texto: string, dentro = e): Promise<void> {
    [...dentro.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!.click();
    await asentar();
  }

  async function asentar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function llenar(indice: number, importe: number): Promise<void> {
    const cuenta = e.querySelector<HTMLSelectElement>('dialog select')!;
    cuenta.selectedIndex = indice;
    cuenta.dispatchEvent(new Event('change'));
    const campo = e.querySelector<HTMLInputElement>('dialog input')!;
    campo.value = String(importe);
    campo.dispatchEvent(new Event('input'));
    await asentar();
  }

  it('muestra la tasa junto al título y los plazos solo al pedirlos', async () => {
    expect(e.querySelector('.titulo-dato')!.textContent).toBe('5 % anual');
    expect(e.querySelector<HTMLElement>('.plazos')!.hidden).toBeTrue();
    await pulsar('Ver plazos');
    expect(e.querySelector<HTMLElement>('.plazos')!.hidden).toBeFalse();
    expect([...e.querySelectorAll('.plazos li')].map((l) => l.textContent!.trim())).toEqual(['3 meses 6 % anual', '2 años 9 % anual']);
  });

  it('cada ahorro llega plegado, con su saldo a la vista', () => {
    const primero = e.querySelector<HTMLDetailsElement>('details.plegable')!;
    expect(primero.open).toBeFalse();
    expect(primero.querySelector('summary')!.textContent).toContain('Viaje');
    expect(primero.querySelector('summary')!.textContent).toContain('$50.00');
  });

  it('el ahorro letras se despliega y dice qué letras ya ahorraron', () => {
    const letras = [...e.querySelectorAll<HTMLDetailsElement>('details.plegable')].at(-1)!;
    expect(letras.open).toBeFalse();
    expect([...letras.querySelectorAll('tbody td:last-child')].map((t) => t.textContent)).toEqual(['Pagada', 'Pendiente']);
  });

  it('depositar recoge el ahorro y el importe y los lleva a Pagar', async () => {
    const ir = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar('Depositar');
    await llenar(2, 20);
    const origenes = () => e.querySelector<HTMLSelectElement>('app-elegir-origen select')!;
    const continuar = () => e.querySelector<HTMLButtonElement>('dialog [type=submit]')!;
    expect(continuar().disabled).toBeTrue();
    origenes().selectedIndex = 2;
    origenes().dispatchEvent(new Event('change'));
    await asentar();
    expect(origenes().selectedOptions[0].textContent).toContain('cuenta principal');
    expect(continuar().disabled).withContext('10 no alcanza para 20').toBeTrue();
    origenes().selectedIndex = 3;
    origenes().dispatchEvent(new Event('change'));
    await asentar();
    await pulsar('Continuar al pago');
    expect(ir).toHaveBeenCalledOnceWith('/app/pagar', { state: { concepto: 'A:8', importe: 20, medio: 'AHORRO:7' } });
  });

  it('retirar no deja pasar del saldo y lleva a Retirar dinero', async () => {
    const ir = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar('Retirar');
    await llenar(1, 60);
    expect(e.querySelector<HTMLButtonElement>('dialog [type=submit]')!.disabled).toBeTrue();
    await llenar(1, 30);
    await pulsar('Continuar al retiro');
    expect(ir).toHaveBeenCalledOnceWith('/app/retiros', { state: { ahorro: 7, importe: 30 } });
  });

  it('desde un ahorro se retira a la cuenta principal sin salir de la pantalla', async () => {
    const retirar = spyOn(TestBed.inject(ApiService), 'retirarAhorro').and.returnValue(of({}) as never);
    await pulsar('Retirar', e.querySelector('details')!);
    const [cuenta, destino] = [...e.querySelectorAll<HTMLSelectElement>('dialog select')];
    expect(cuenta.selectedOptions[0].textContent).toContain('Viaje');
    destino.selectedIndex = 1;
    destino.dispatchEvent(new Event('change'));
    await llenar(1, 30);
    await pulsar('Pasar a mi cuenta', e.querySelector('dialog')!);
    expect(retirar).toHaveBeenCalledOnceWith(7, 30, jasmine.any(String));
    expect(e.querySelector('dialog')).toBeNull();
  });

  it('la X avisa si hay datos escritos y cierra solo al aceptar', async () => {
    const avisar = spyOn(TestBed.inject(DialogoService), 'confirmar').and.resolveTo(false);
    await pulsar('Depositar');
    await llenar(1, 20);
    const equis = () => e.querySelector<HTMLButtonElement>('dialog [aria-label=Cerrar]')!.click();
    equis();
    await asentar();
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(e.querySelector('dialog')!.open).toBeTrue();
    avisar.and.resolveTo(true);
    equis();
    await asentar();
    await new Promise((listo) => setTimeout(listo, 50));
    await asentar();
    expect(e.querySelector('dialog')).toBeNull();
  });

  it('crear ahorro pide el nombre y confirma en la misma ventana', async () => {
    const crear = spyOn(TestBed.inject(ApiService), 'crearAhorroNormal').and.returnValue(of({}) as never);
    await pulsar('Crear ahorro');
    expect(e.querySelector<HTMLInputElement>('dialog input')!.value).toBe('Mi ahorro 3');
    await pulsar('Crear ahorro', e.querySelector('dialog')!);
    expect(crear).toHaveBeenCalledTimes(1);
    expect(e.querySelector('dialog')!.textContent).toContain('«Mi ahorro 3» creado');
  });
});
