import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of, switchMap } from 'rxjs';

import { ApiService, SolicitudDeposito } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { AdjuntarComprobante } from '../../shared/components/adjuntar-comprobante';
import { DialogoService } from '../../shared/components/dialogo';
import { Estado } from '../../shared/components/estado';
import { mensajeDeError } from '../../shared/utils/errores';

@Component({
  selector: 'app-depositos',
  imports: [AdjuntarComprobante, CurrencyPipe, DatePipe, Estado, FormsModule],
  template: `
    <h1>Depositar dinero</h1>
    @if (motivo) { <p class="alerta-atraso" role="alert">{{ motivo }}</p> }
    <p class="suave">Haga la transferencia y avísenos aquí cuánto depositó, con el comprobante. El importe se suma a su saldo cuando el personal confirme que lo recibió.</p>
    <!-- Decisión del propietario (06/12/2026): desde su cuenta, solo por transferencia; el efectivo, en la ventanilla. -->
    <p class="alerta-atraso">¿En efectivo? Entréguelo en la ventanilla de tesorería: el tesorero lo registra al momento y no necesita avisarlo aquí.</p>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }

    <form class="tarjeta estrecho" (ngSubmit)="solicitar()">
      <label>Importe transferido (USD) <input type="number" min="0" step="any" name="importe" [(ngModel)]="importe" /></label>
      <app-adjuntar-comprobante etiqueta="Comprobante de la transferencia (obligatorio)" [(archivo)]="comprobante" [ocupado]="enviando()" />
      <button type="submit" [disabled]="!valido() || enviando()">Avisar depósito</button>
    </form>

    <h2>Mis depósitos</h2>
    @if (solicitudes(); as lista) {
      @if (lista.length) {
        <div class="tabla">
          <table>
            <thead><tr><th scope="col">Código</th><th scope="col">Fecha</th><th scope="col" class="num">Importe</th><th scope="col">Medio</th><th scope="col">Comprobante</th><th scope="col">Estado</th><th scope="col">Detalle</th><th scope="col">Acción</th></tr></thead>
            <tbody>
              @for (s of lista; track s.id) {
                <tr>
                  <td class="codigo">{{ s.codigo }}</td>
                  <td>{{ s.fecha | date: 'dd/MM/yyyy HH:mm' : 'America/Guayaquil' }}</td>
                  <td class="num">{{ s.importe | currency: 'USD' }}</td>
                  <td>{{ s.medio === 'EFECTIVO' ? 'Efectivo' : 'Transferencia' }}</td>
                  <td>
                    @if (s.comprobantes) {
                      Adjunto
                    } @else if (s.estado === 'PENDIENTE') {
                      <app-adjuntar-comprobante etiqueta="" (archivoChange)="adjuntar(s, $event)" />
                    } @else {
                      —
                    }
                  </td>
                  <td><app-estado [valor]="s.estado" /></td>
                  <td>{{ s.motivo ?? '—' }}</td>
                  <td>@if (s.estado === 'PENDIENTE') { <button type="button" class="secundario" (click)="cancelar(s)">Cancelar</button> }</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="vacio">Aún no ha avisado depósitos.</p>
      }
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }
  `,
})
export class Depositos implements OnInit {
  private readonly api = inject(ApiService);
  private readonly dialogo = inject(DialogoService);

  protected readonly solicitudes = signal<SolicitudDeposito[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly enviando = signal(false);
  /** Explicación cuando se llega aquí porque faltó saldo para otra operación. */
  protected readonly motivo: string | null = (inject(Router).getCurrentNavigation()?.extras.state?.['aviso'] as string) ?? null;

  protected importe: number | null = null;
  private readonly medio = 'TRANSFERENCIA';
  protected readonly comprobante = signal<File | null>(null);

  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no duplique.
  private clave: string = crypto.randomUUID();

  constructor() {
    alCambiar(() => this.ngOnInit());
  }

  ngOnInit(): void {
    this.api.misDepositos().subscribe({ next: (s) => this.solicitudes.set(s.filter((x) => !x.pago)), error: (e) => this.error.set(mensajeDeError(e)) });
  }

  protected valido(): boolean {
    return !!this.importe && this.importe > 0 && !!this.comprobante();
  }

  protected solicitar(): void {
    this.error.set(null);
    this.aviso.set(null);
    this.enviando.set(true);
    const archivo = this.comprobante();
    this.api.solicitarDeposito({ importe: this.importe!, medio: this.medio }, this.clave).pipe(
      switchMap((s) => (archivo ? this.api.subirComprobantes('DEPOSITO', s.id, [archivo]) : of(null))),
    ).subscribe({
      next: () => {
        this.clave = crypto.randomUUID();
        this.importe = null;
        this.comprobante.set(null);
        this.enviando.set(false);
        this.aviso.set('Depósito registrado. Se sumará a su saldo cuando el personal lo confirme.');
        this.ngOnInit();
      },
      error: (e) => {
        // Si el aviso se creó pero falló el comprobante, se puede adjuntar desde la tabla.
        this.clave = crypto.randomUUID();
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
        this.ngOnInit();
      },
    });
  }

  protected adjuntar(s: SolicitudDeposito, archivo: File | null): void {
    if (!archivo) {
      return;
    }
    this.error.set(null);
    this.api.subirComprobantes('DEPOSITO', s.id, [archivo]).subscribe({
      next: () => {
        this.aviso.set('Comprobante adjuntado.');
        this.ngOnInit();
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected async cancelar(s: SolicitudDeposito): Promise<void> {
    if (await this.dialogo.confirmar('¿Cancelar este aviso de depósito?', 'Cancelar aviso', true)) {
      this.error.set(null);
      this.api.cancelarDeposito(s.id).subscribe({ next: () => this.ngOnInit(), error: (e) => this.error.set(mensajeDeError(e)) });
    }
  }
}
