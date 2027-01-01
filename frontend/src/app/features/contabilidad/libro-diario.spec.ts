import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { LibroDiarioPagina } from './libro-diario';

describe('Libro diario', () => {
  it('abre con el mes en curso puesto en el selector', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const pedir = spyOn(TestBed.inject(ApiService), 'hojaDiario').and.returnValue(of({
      periodo: '2027-01', columnas: [], cajaInicial: 0, saldosIniciales: {}, filas: [], entradas: 5, salidas: 2, movimientosMes: {}, cajaFinal: 3, saldosFinales: {},
    }) as never);
    const fixture = TestBed.createComponent(LibroDiarioPagina);
    const e = fixture.nativeElement as HTMLElement;
    for (let i = 0; i < 2; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    expect(pedir).toHaveBeenCalledOnceWith(null);
    expect(e.querySelector<HTMLInputElement>('[name=periodo]')!.value).toBe('2027-01');
    expect(e.querySelector('.total-partes')!.textContent).toContain('Ingresos+$5.00');
    expect(e.querySelector('.total-partes')!.textContent).toContain('Egresos−$2.00');
  });
});
