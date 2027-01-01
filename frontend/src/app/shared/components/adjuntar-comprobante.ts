import { Component, input, model, signal } from '@angular/core';
import { Camera, LucideAngularModule, Paperclip } from 'lucide-angular';

import { prepararComprobante } from '../utils/comprobante';

/** Un solo comprobante: un PDF o una foto, guardada o tomada en el momento (pedido del propietario, 01/01/2027). */
@Component({
  selector: 'app-adjuntar-comprobante',
  imports: [LucideAngularModule],
  template: `
    <div class="comprobante" role="group" [attr.aria-label]="etiqueta() || 'Comprobante'">
      @if (etiqueta()) { <p class="mb-1 text-sm font-medium">{{ etiqueta() }}</p> }
      <div class="comprobante-botones">
        <label><lucide-icon [img]="iconos.Paperclip" [size]="18" aria-hidden="true" /> Foto o PDF
          <input class="sr-only" type="file" accept="image/*,application/pdf" [disabled]="ocupado() || preparando()" (change)="elegir($event)" />
        </label>
        <label class="tomar-foto"><lucide-icon [img]="iconos.Camera" [size]="18" aria-hidden="true" /> Tomar foto
          <input class="sr-only" type="file" accept="image/*" capture="environment" [disabled]="ocupado() || preparando()" (change)="elegir($event)" />
        </label>
      </div>
      <div role="status">
        @if (preparando()) { <p class="comprobante-elegido">Preparando…</p> } @else if (archivo(); as a) { <p class="comprobante-elegido">✓ {{ a.name }}</p> }
      </div>
      @if (error()) { <p class="error mt-2" role="alert">{{ error() }}</p> }
    </div>
  `,
})
export class AdjuntarComprobante {
  readonly etiqueta = input.required<string>();
  readonly ocupado = input(false);
  readonly archivo = model<File | null>(null);

  protected readonly iconos = { Camera, Paperclip };
  protected readonly preparando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async elegir(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const elegido = campo.files?.[0];
    // Vacío otra vez, para poder elegir el mismo archivo si algo falla.
    campo.value = '';
    if (!elegido) {
      return;
    }
    this.error.set(null);
    this.archivo.set(null);
    this.preparando.set(true);
    try {
      this.archivo.set(await prepararComprobante(elegido));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.preparando.set(false);
    }
  }
}
