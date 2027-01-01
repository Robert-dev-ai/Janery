import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, LucideIconData } from 'lucide-angular';

/** Tarjeta de indicador. El valor llega ya calculado por el backend y formateado por quien la usa. */
@Component({
  selector: 'app-indicador',
  imports: [LucideAngularModule, RouterLink],
  template: `
    <a class="indicador" [routerLink]="ruta()">
      <p class="indicador-titulo">
        <span class="indicador-icono" [class]="'tono-' + tono()"><lucide-icon [img]="icono()" [size]="16" aria-hidden="true" /></span>
        {{ titulo() }}
        @if (dato()) { <span class="indicador-dato">{{ dato() }}</span> }
      </p>
      <p class="indicador-valor">{{ valor() }}@if (enlace()) { <span class="indicador-enlace">{{ enlace() }}</span> }</p>
      @if (nota()) { <p class="indicador-nota">{{ nota() }}</p> }
      @if (alerta()) { <p class="indicador-alerta">{{ alerta() }}</p> }
    </a>
  `,
})
export class Indicador {
  readonly titulo = input.required<string>();
  readonly valor = input.required<string | number | null>();
  readonly ruta = input.required<string>();
  readonly icono = input.required<LucideIconData>();
  readonly tono = input<'primario' | 'informacion' | 'advertencia'>('primario');
  readonly nota = input<string | null>(null);
  /** Cifra corta a la altura del título, como un porcentaje. */
  readonly dato = input<string | null>(null);
  /** Texto pequeño frente al valor. Toda la tarjeta ya es un enlace. */
  readonly enlace = input<string | null>(null);
  /** Lo atrasado, en rojo debajo del valor. */
  readonly alerta = input<string | null>(null);
}
