import { Component, DestroyRef, inject, input, NgZone, signal } from '@angular/core';
import { ChevronDown, LucideAngularModule } from 'lucide-angular';

/**
 * Título con una flechita que muestra su explicación por unos segundos, en lugar de dejar el texto fijo en la pantalla
 * (pedido del propietario, 01/01/2027). Otro toque la oculta antes. La explicación es el contenido de la etiqueta.
 */
@Component({
  selector: 'app-ayuda',
  imports: [LucideAngularModule],
  template: `
    <div class="ayuda-cabeza">
      <h2 [class]="claseTitulo()">{{ titulo() }}</h2>
      <button type="button" class="icono-boton" [attr.aria-label]="'Qué es ' + titulo()" title="Qué es" [attr.aria-expanded]="visible()" (click)="alternar()">
        <lucide-icon [img]="iconos.ChevronDown" [size]="20" [strokeWidth]="3" aria-hidden="true" />
      </button>
    </div>
    <div role="status">@if (visible()) { <p class="ayuda-texto"><ng-content /></p> }</div>
  `,
})
export class Ayuda {
  readonly titulo = input.required<string>();
  readonly segundos = input.required<number>();
  readonly claseTitulo = input('');

  private readonly zona = inject(NgZone);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  protected readonly visible = signal(false);
  protected readonly iconos = { ChevronDown };

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  protected alternar(): void {
    clearTimeout(this.temporizador);
    this.visible.update((v) => !v);
    if (this.visible()) {
      // Fuera de la zona: la espera no cuenta como trabajo pendiente de la pantalla.
      this.zona.runOutsideAngular(() => (this.temporizador = setTimeout(() => this.visible.set(false), this.segundos() * 1000)));
    }
  }
}
