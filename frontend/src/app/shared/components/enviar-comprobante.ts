import { Component, computed, inject, input, signal } from '@angular/core';

import { mensajeDeError } from '../utils/errores';
import { DatosRecibo, enviarComprobante, nombreArchivo, reciboPdf } from '../utils/recibo';
import { VisorService } from './visor-servicio';
import { enlaceWhatsapp } from '../utils/whatsapp';

/**
 * Comprobante de dinero que entró o salió (categoría «Comprobantes» de WhatsApp, 06/12/2026): el PDF con el logo de Janery
 * y el mensaje para la persona. Lo usan la ventanilla y las solicitudes.
 */
@Component({
  selector: 'app-enviar-comprobante',
  template: `
    <div class="acciones">
      <button type="button" class="boton-whatsapp" [disabled]="ocupado()" (click)="enviar()">Enviar por WhatsApp</button>
      <button type="button" class="secundario" [disabled]="ocupado()" (click)="ver()">Ver PDF</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    <p class="suave">
      @if (enlace()) {
        En el celular se abre el menú para compartir: elija WhatsApp y a {{ nombre() }}. En la computadora se descarga el PDF y
        se abre el chat de {{ nombre() }} con el mensaje escrito: arrastre el PDF al chat y envíe.
      } @else {
        {{ nombre() }} no tiene celular registrado: en la computadora solo se descarga el PDF; en el celular puede elegir el contacto.
      }
    </p>
  `,
})
export class EnviarComprobante {
  readonly datos = input.required<DatosRecibo>();
  /** El mensaje que acompaña al PDF. */
  readonly texto = input.required<string>();
  readonly telefono = input<string | null>(null);
  readonly nombre = input('la persona');

  protected readonly enlace = computed(() => enlaceWhatsapp(this.telefono(), this.texto()));
  protected readonly ocupado = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async enviar(): Promise<void> {
    await this.hacer(() => enviarComprobante(this.datos(), this.texto(), this.enlace()));
  }

  private readonly visor = inject(VisorService);

  /** Se ve aquí mismo; el visor tiene el botón para descargarlo. */
  protected ver(): void {
    this.visor.abrir(nombreArchivo(this.datos()), reciboPdf(this.datos()), 'pdf');
  }

  private async hacer(accion: () => Promise<void>): Promise<void> {
    this.ocupado.set(true);
    this.error.set(null);
    try {
      await accion();
    } catch (e) {
      this.error.set(mensajeDeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
}
