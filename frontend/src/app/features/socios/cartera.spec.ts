import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { Cartera } from './cartera';

describe('Cartera', () => {
  it('dice debajo de cada emergente si es de socios o de clientes', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const credito = (id: number, familia: string) => ({ id, codigo: 'C' + id, familia, modalidad: null, saldoInicial: 10, saldoActual: 10, cargosPorPagar: 0, totalDeuda: 10, entregas: [] });
    const persona = (id: number, socio: boolean, familia: string) => ({ id, nombre: 'P' + id, socio, creditos: [credito(id, familia)], saldoActual: 10, cargosPorPagar: 0, totalDeuda: 10, letrasAtrasadas: 0 });
    spyOn(TestBed.inject(ApiService), 'carteraGeneral').and.returnValue(of([persona(1, false, 'EMERGENTE_CLIENTE'), persona(2, true, 'EMERGENTE_SOCIO')]) as never);
    const fixture = TestBed.createComponent(Cartera);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const secciones = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.seccion')].slice(1);
    const textos = secciones.map((s) => [s.querySelector('h2')!.textContent, s.querySelector('.subtitulo-dato')!.textContent]);
    expect(textos).toEqual([['Cupo emergente', 'Emergente socios'], ['Emergente', 'Clientes']]);
  });
});
