import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NEVER, of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { Inversiones } from './inversiones';

describe('Mi fondo personal', () => {
  async function crear(cambios: object = {}, variaciones: object[] = []) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const api = TestBed.inject(ApiService);
    spyOn(api, 'miResumenSocio').and.returnValue(of({ valorActual: 300, porcentaje: 10, totalInicial: 200, totalObligatorio: 30, obligatorioAnio: 2.5, cajaChicaAnio: 0, periodoActual: '2027-01', totalPersonal: 50, totalCajaChica: 5,
      compraventas: 0, gananciasAnio: 9, rendimientoMes: 1, rendimientoAnio: 9, gananciasDisponibles: 40, obligacionesPendientes: 0, retiroAutorizado: true,
      aportesAtrasados: 0, aporteObligatorio: 2.5, aporteCajaChica: 2.5, ...cambios }) as never);
    spyOn(api, 'miParticipacion').and.returnValue(of([{ variaciones }]) as never);
    spyOn(api, 'miCuenta').and.returnValue(of({ saldoDisponible: 100 }) as never);
    spyOn(api, 'misAhorros').and.returnValue(of([]));
    spyOn(api, 'miCalendario').and.returnValue(of([{ periodo: '2027-01', obligatorioPagado: true, cajaChicaPagado: false }, { periodo: '2027-02', obligatorioPagado: false, cajaChicaPagado: false }]));
    const fixture = TestBed.createComponent(Inversiones);
    const e = fixture.nativeElement as HTMLElement;
    const asentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await asentar();
    const boton = (texto: string, dentro: Element = e) => [...dentro.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
    const pulsar = async (texto: string, dentro: Element = e) => {
      boton(texto, dentro).click();
      await asentar();
    };
    const escribir = async (valor: string) => {
      const campo = e.querySelector<HTMLInputElement>('dialog input')!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      await asentar();
    };
    return { api, e, detectar: () => fixture.detectChanges(), asentar, boton, pulsar, escribir };
  }

  it('Retirar bloqueado no abre nada y explica la regla durante 10 segundos', async () => {
    const { e, boton, detectar } = await crear({ retiroAutorizado: false });
    jasmine.clock().install();
    try {
      boton('Retirar').click();
      jasmine.clock().tick(9900);
      expect(boton('Retirar').getAttribute('aria-disabled')).toBe('true');
      detectar();
      expect(e.querySelector('.alerta')!.textContent).toContain('presidente');
      expect(e.querySelector('.alerta')!.textContent).toContain('del 1 al 31 de enero');
      expect(e.querySelector('dialog')).toBeNull();
      jasmine.clock().tick(200);
      detectar();
      expect(e.querySelector('.alerta')).toBeNull();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('los aportes mensuales son solo los del año; los de años anteriores se suman a los personales', async () => {
    const { e } = await crear();
    const aportes = [...e.querySelectorAll('section')].find((s) => s.querySelector('h2')!.textContent === 'Aportes')!;
    expect([...aportes.querySelectorAll('.importe')].map((i) => i.textContent)).toEqual(['$2.50', '$77.50', '$0.00']);
  });

  it('el fondo se ve sin esperar al historial', async () => {
    const { api, e } = await crear();
    (api.miParticipacion as jasmine.Spy).and.returnValue(NEVER);
    const otra = TestBed.createComponent(Inversiones);
    otra.detectChanges();
    const pantalla = otra.nativeElement as HTMLElement;
    expect(pantalla.textContent).toContain('$300.00');
    expect(pantalla.textContent).toContain('Cargando…');
    expect(e.textContent).not.toContain('Cargando…');
  });

  it('el historial va en páginas de 20', async () => {
    const { e, pulsar } = await crear({}, Array.from({ length: 25 }, () => ({ tipo: 'GANANCIA', importe: 1, fecha: '2027-01-01' })));
    expect(e.querySelectorAll('tbody tr').length).toBe(20);
    await pulsar('Siguiente');
    expect(e.querySelectorAll('tbody tr').length).toBe(5);
  });

  it('las ganancias se pueden pasar a los aportes personales', async () => {
    const { api, e, asentar, pulsar, escribir } = await crear();
    const retirar = spyOn(api, 'retirarGanancias').and.returnValue(of({}));
    await pulsar('Retirar');
    await escribir('15');
    const destino = e.querySelector<HTMLSelectElement>('dialog select')!;
    destino.selectedIndex = 1;
    destino.dispatchEvent(new Event('change'));
    await asentar();
    await pulsar('Retirar', e.querySelector('dialog form')!);
    expect(retirar).toHaveBeenCalledOnceWith(15, 'APORTE_PERSONAL', jasmine.any(String));
    expect(e.querySelector('dialog')).toBeNull();
  });

  it('pagar aportes elige los meses e invertir el importe, y los dos llevan a Pagar', async () => {
    const { e, asentar, pulsar, escribir } = await crear();
    const ir = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const origen = async () => {
      const lista = e.querySelector<HTMLSelectElement>('app-elegir-origen select')!;
      lista.value = 'CUENTA';
      lista.dispatchEvent(new Event('change'));
      await asentar();
    };
    await pulsar('Pagar aportes');
    await asentar();
    e.querySelector<HTMLInputElement>('dialog input:not(:disabled)')!.click();
    await asentar();
    await origen();
    await pulsar('Ir a pagar');
    expect(ir).toHaveBeenCalledWith('/app/pagar', { state: { concepto: 'APORTE_OBLIGATORIO', periodos: ['2027-02'], medio: 'CUENTA' } });
    await pulsar('Invertir');
    await escribir('25');
    await origen();
    await pulsar('Continuar al pago');
    expect(ir).toHaveBeenCalledWith('/app/pagar', { state: { concepto: 'APORTE_PERSONAL', importe: 25, medio: 'CUENTA' } });
  });
});
