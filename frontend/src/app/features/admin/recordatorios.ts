import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AportePendiente, ApiService, LetraPorRecordar, Recordatorios as DatosRecordatorios } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { mensajeDeError } from '../../shared/utils/errores';
import { enlaceWhatsapp, recordatorioAporte, recordatorioLetra } from '../../shared/utils/whatsapp';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Categoría «Recordatorios» de WhatsApp (pedido del propietario, 06/12/2026): a quién escribirle hoy por sus letras o sus
 * aportes. Cada botón abre el chat de la persona con el recordatorio escrito; quien atiende revisa y pulsa enviar.
 */
@Component({
  selector: 'app-recordatorios',
  imports: [CurrencyPipe, DatePipe, FormsModule, NgTemplateOutlet],
  template: `
    <h1>Recordatorios</h1>
    <p class="suave">A quién recordarle sus letras o aportes por WhatsApp. «Recordar» abre el chat de la persona con el mensaje escrito: revíselo y pulse enviar.</p>
    <div class="herramientas">
      <label>Letras que vencen en los próximos
        <select [ngModel]="dias()" (ngModelChange)="elegir($event)">
          @for (d of opcionesDias; track d) { <option [ngValue]="d">{{ d === 0 ? 'solo las ya vencidas' : d + ' días' }}</option> }
        </select>
      </label>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (datos(); as d) {
      <section class="seccion">
        <h2 class="seccion-titulo">Letras atrasadas</h2>
        @if (atrasadas().length) {
          <div class="tabla">
            <table class="tabla-compacta">
              <thead><tr><th scope="col">Persona</th><th scope="col">Crédito</th><th scope="col">Venció</th><th scope="col" class="num">Debe hoy</th><th scope="col"></th></tr></thead>
              <tbody>
                @for (l of atrasadas(); track l.codigo) {
                  <tr>
                    <td>{{ l.titular }}</td>
                    <td>{{ l.codigo }}<small class="suave block">Letra {{ l.letra }}{{ l.letrasVencidas > 1 ? ' y ' + (l.letrasVencidas - 1) + ' más' : '' }}</small></td>
                    <td>{{ l.vencimiento | date: 'dd/MM/yyyy' : 'UTC' }}<small class="negativo block">{{ l.diasAtraso }} {{ l.diasAtraso === 1 ? 'día' : 'días' }}</small></td>
                    <td class="num"><strong>{{ l.debe | currency: 'USD' }}</strong></td>
                    <td><ng-container *ngTemplateOutlet="boton; context: { $implicit: letra(l) }" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="vacio">Nadie tiene letras atrasadas.</p>
        }
      </section>

      <section class="seccion">
        <h2 class="seccion-titulo">Letras por vencer</h2>
        @if (porVencer().length) {
          <div class="tabla">
            <table class="tabla-compacta">
              <thead><tr><th scope="col">Persona</th><th scope="col">Crédito</th><th scope="col">Vence</th><th scope="col" class="num">Letra</th><th scope="col"></th></tr></thead>
              <tbody>
                @for (l of porVencer(); track l.codigo) {
                  <tr>
                    <td>{{ l.titular }}</td>
                    <td>{{ l.codigo }}<small class="suave block">Letra {{ l.letra }}</small></td>
                    <td>{{ l.vencimiento | date: 'dd/MM/yyyy' : 'UTC' }}</td>
                    <td class="num"><strong>{{ l.debe | currency: 'USD' }}</strong>@if (l.debe !== l.valorLetra) { <small class="suave block">de {{ l.valorLetra | currency: 'USD' }}</small> }</td>
                    <td><ng-container *ngTemplateOutlet="boton; context: { $implicit: letra(l) }" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="vacio">{{ d.diasAntes === 0 ? 'Elija cuántos días adelante mirar.' : 'Ninguna letra vence en esos días.' }}</p>
        }
      </section>

      <section class="seccion">
        <h2 class="seccion-titulo">Aportes mensuales pendientes</h2>
        @if (d.aportes.length) {
          <div class="tabla">
            <table class="tabla-compacta">
              <thead><tr><th scope="col">Socio</th><th scope="col">Meses</th><th scope="col" class="num">Total</th><th scope="col"></th></tr></thead>
              <tbody>
                @for (a of d.aportes; track a.personaId) {
                  <tr>
                    <td>{{ a.titular }}</td>
                    <td>{{ meses(a) }}</td>
                    <td class="num"><strong>{{ a.total | currency: 'USD' }}</strong></td>
                    <td><ng-container *ngTemplateOutlet="boton; context: { $implicit: aporte(a) }" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="vacio">Todos los socios están al día con su aporte mensual.</p>
        }
      </section>
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }

    <ng-template #boton let-enlace>
      @if (enlace) {
        <a class="boton boton-whatsapp" [href]="enlace" target="_blank" rel="noopener">Recordar</a>
      } @else {
        <small class="suave">Sin celular</small>
      }
    </ng-template>
  `,
})
export class Recordatorios implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly opcionesDias = [0, 3, 7, 15, 31];
  protected readonly dias = signal(7);
  protected readonly datos = signal<DatosRecordatorios | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly atrasadas = computed(() => (this.datos()?.letras ?? []).filter((l) => l.letrasVencidas > 0)
    .sort((a, b) => b.diasAtraso - a.diasAtraso));
  protected readonly porVencer = computed(() => (this.datos()?.letras ?? []).filter((l) => l.letrasVencidas === 0));

  constructor() {
    alCambiar(() => this.cargar());
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected elegir(dias: number): void {
    this.dias.set(dias);
    this.cargar();
  }

  protected letra(l: LetraPorRecordar): string | null {
    return enlaceWhatsapp(l.telefono, recordatorioLetra(l));
  }

  protected aporte(a: AportePendiente): string | null {
    return enlaceWhatsapp(a.telefono, recordatorioAporte(a));
  }

  protected meses(a: AportePendiente): string {
    return a.meses.map((p) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(2, 4)}`).join(', ');
  }

  private cargar(): void {
    this.api.recordatorios(this.dias()).subscribe({ next: (d) => this.datos.set(d), error: (e) => this.error.set(mensajeDeError(e)) });
  }
}
