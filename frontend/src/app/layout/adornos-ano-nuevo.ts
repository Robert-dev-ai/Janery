import { Component } from '@angular/core';

import { anoQueEmpieza, esTemporadaAnoNuevo } from './ano-nuevo';

/**
 * Adornos de Año Nuevo (pedido del propietario, 01/01/2027): un gorro de fiesta sobre la foto de perfil y adornos junto a la
 * marca del panel, en las mismas fechas que el confeti. Son dibujos: no reciben clics ni los lee el lector de pantalla.
 */
@Component({
  selector: 'app-gorro-fiesta',
  template: `
    @if (temporada) {
      <svg viewBox="0 0 24 26" aria-hidden="true">
        <path d="M12 4 L20 23 Q12 26 4 23 Z" fill="#15803d" />
        <path d="M9.9 9 L14.1 9 L15.8 13 L8.2 13 Z M6.5 17 L17.5 17 L19.2 21 L4.8 21 Z" fill="#e9b949" />
        <path d="M4 23 Q12 26 20 23" fill="none" stroke="#f7e3a1" stroke-width="2" stroke-linecap="round" />
        <path d="M12 0 L13.1 2.7 L16 3 L13.8 4.9 L14.5 7.7 L12 6.2 L9.5 7.7 L10.2 4.9 L8 3 L10.9 2.7 Z" fill="#f4c430" />
      </svg>
    }
  `,
  styles: `
    :host { position: absolute; top: -10px; left: calc(50% - 4px); width: 20px; height: 22px; pointer-events: none;
      transform: rotate(16deg); filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.3)); }
    svg { display: block; width: 100%; height: 100%; }
  `,
})
export class GorroFiesta {
  protected readonly temporada = esTemporadaAnoNuevo();
}

/** Un destello sobre el logo y el año que cuelga de una guirnalda junto al nombre. */
@Component({
  selector: 'app-adorno-marca',
  template: `
    @if (temporada) {
      <svg class="destello" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 2 L12 9 L19 11 L12 13 L10 20 L8 13 L1 11 L8 9 Z" fill="#f4c430" />
        <path d="M19 1 L20 4 L23 5 L20 6 L19 9 L18 6 L15 5 L18 4 Z" fill="#fff3c4" />
      </svg>
      <svg class="guirnalda" viewBox="0 0 96 32" aria-hidden="true">
        <path d="M0 3 Q48 13 96 3" fill="none" stroke="#c9a227" stroke-width="1.4" />
        @for (c of cifras; track $index) {
          <line [attr.x1]="c.x" [attr.y1]="c.y - 6" [attr.x2]="c.x" [attr.y2]="c.y" stroke="#c9a227" stroke-width="0.8" />
          <rect [attr.x]="c.x - 7" [attr.y]="c.y" width="14" height="17" rx="2.5" [attr.fill]="c.fondo" />
          <text [attr.x]="c.x" [attr.y]="c.y + 13" text-anchor="middle" font-size="13" font-weight="800" [attr.fill]="c.tinta">{{ c.cifra }}</text>
        }
      </svg>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .destello { position: absolute; top: 5px; left: 11px; width: 22px; height: 22px; filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.3)); }
    .guirnalda { position: absolute; top: 0; right: 8px; width: 84px; height: 28px; }
  `,
})
export class AdornoMarca {
  protected readonly temporada = esTemporadaAnoNuevo();
  protected readonly cifras = [...String(anoQueEmpieza())].map((cifra, i) => ({
    cifra,
    x: 18 + i * 20,
    y: i === 0 || i === 3 ? 11 : 13,
    fondo: i % 2 ? '#15803d' : '#f4c430',
    tinta: i % 2 ? '#ffffff' : '#3d2c00',
  }));
}
