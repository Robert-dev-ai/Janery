import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { AreaCajaChica } from './caja-chica';

describe('Caja chica', () => {
  async function abrir(url: string) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const api = TestBed.inject(ApiService);
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url').and.returnValue(url);
    const navegar = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    spyOn(api, 'cajaChica').and.returnValue(of({ saldo: 40, moneda: 'USD', movimientos: { contenido: [], pagina: 0, tamano: 20, total: 0 } }) as never);
    spyOn(api, 'condicionesSocio').and.returnValue(of({ aporteCajaChica: 2.5 }) as never);
    spyOn(api, 'miCalendario').and.returnValue(of([{ periodo: '2027-01', obligatorioPagado: false, cajaChicaPagado: false }]) as never);
    const gasto = spyOn(api, 'gastoCajaChica').and.returnValue(of({}) as never);
    const socios = spyOn(api, 'sociosCajaChica').and.returnValue(of([]));
    const fixture = TestBed.createComponent(AreaCajaChica);
    const e = fixture.nativeElement as HTMLElement;
    const asentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await asentar();
    const botones = () => [...e.querySelectorAll<HTMLButtonElement>('.acciones-fijas button')];
    return { e, asentar, botones, navegar, gasto, socios };
  }

  it('en el área de socios solo muestra el resumen y pagar la propia', async () => {
    const { e, asentar, botones, socios } = await abrir('/app/socios/caja-chica');
    expect(botones().map((b) => b.textContent!.trim())).toEqual(['Pagar caja chica']);
    expect(e.textContent).toContain('$40.00');
    expect(socios).not.toHaveBeenCalled();
    botones()[0].click();
    await asentar();
    expect(e.querySelector('dialog h2')!.textContent).toBe('Pagar caja chica');
    expect(e.querySelectorAll('dialog .meses input').length).toBe(1);
  });

  it('al elegir los meses ofrece ir a pagarlos, sin cobrar en la ventana', async () => {
    const { e, asentar, botones, navegar } = await abrir('/app/socios/caja-chica');
    botones()[0].click();
    await asentar();
    const meses = e.querySelector<HTMLInputElement>('dialog .meses input')!;
    meses.click();
    await asentar();
    expect(e.querySelector('dialog')!.textContent).toContain('Ir a pagar 1 mes: $2.50');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('en la pantalla del cargo registra gastos y recibe aportes, y la ventana se cierra al terminar', async () => {
    const { e, asentar, botones, gasto } = await abrir('/areas/caja-chica');
    expect(botones().map((b) => b.textContent!.trim())).toEqual(['Recibir aporte', 'Registrar gasto']);
    botones()[1].click();
    await asentar();
    const escribir = (nombre: string, valor: string) => {
      const campo = e.querySelector<HTMLInputElement>('dialog [name=' + nombre + ']')!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    escribir('importe', '3');
    escribir('detalle', 'Útiles');
    await asentar();
    e.querySelector<HTMLButtonElement>('dialog [type=submit]')!.click();
    await asentar();
    expect(gasto).toHaveBeenCalledOnceWith(3, 'Útiles', jasmine.any(String));
    expect(e.querySelector('dialog')).toBeNull();
    expect(e.textContent).toContain('Gasto registrado.');
  });
});
