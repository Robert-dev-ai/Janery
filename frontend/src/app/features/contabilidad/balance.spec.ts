import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { Balance } from './balance';

describe('Balance general', () => {
  it('pone en negrita los títulos y explica cada indicador solo al tocar su flechita', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const parte = (titulo: string) => ({ titulo, lineas: [], total: 0 });
    spyOn(TestBed.inject(ApiService), 'estadoContable').and.returnValue(of({
      periodo: '2027-01', ganancias: parte('Ganancias'), gastos: parte('Gastos'), resultadoMes: 0, activoCorriente: parte('Activo corriente'),
      activosFijos: parte('Activos fijos'), pasivos: parte('Pasivos'), capital: parte('Capital'), totalActivos: 0, totalPasivoCapital: 0, diferencia: 0,
      indicadores: [{ nombre: 'Liquidez', valor: 50, explicacion: 'Caja sobre total de pasivos' }],
    }) as never);
    const fixture = TestBed.createComponent(Balance);
    const e = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect([...e.querySelectorAll('.titulo-cuenta')].map((t) => t.textContent)).toEqual(['Ganancias', 'Gastos', 'Activo corriente', 'Activos fijos', 'Pasivos', 'Capital']);
    expect(e.textContent).not.toContain('Caja sobre total de pasivos');
    e.querySelector<HTMLButtonElement>('[aria-label="Qué es Liquidez"]')!.click();
    fixture.detectChanges();
    expect(e.textContent).toContain('Caja sobre total de pasivos');
  });
});
