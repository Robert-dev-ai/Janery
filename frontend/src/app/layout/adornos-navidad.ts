import { Component } from '@angular/core';

import { esTemporadaNavidad } from './nieve';

/**
 * Adornos de Navidad (pedido del propietario, 11/12/2026): un gorrito sobre la foto de perfil y adornos junto a la marca del
 * panel. Como la nieve, solo del 1 de diciembre al 6 de enero. Son dibujos: no reciben clics ni los lee el lector de pantalla.
 */
@Component({
  selector: 'app-gorro-navidad',
  template: `
    @if (temporada) {
      <!-- «Santa Hat» de TheresaKnott (Openclipart, dominio público CC0), de freesvg.org/santa-claus-hat-vector. -->
      <img src="gorro-navidad.png" alt="" />
    }
  `,
  styles: `
    /* La imagen es cuadrada y el gorro ocupa su mitad de abajo; volteada, la punta cae a la derecha y el borde de piel
       queda en su tercio izquierdo, que se centra sobre la foto. */
    :host { position: absolute; top: -18px; left: calc(50% - 12px); width: 36px; height: 36px; pointer-events: none;
      transform: scaleX(-1) rotate(-6deg); filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.25)); }
    img { display: block; width: 100%; height: 100%; }
  `,
})
export class GorroNavidad {
  protected readonly temporada = esTemporadaNavidad();
}

/** Acebo sobre el logo y una tira de esferas que cuelga junto al nombre. */
@Component({
  selector: 'app-adorno-marca',
  template: `
    @if (temporada) {
      <svg class="acebo" viewBox="0 0 30 22" aria-hidden="true">
        <path d="M14 12 C10 4 4 3 1 6 C4 7 4 10 2 12 C5 12 7 14 7 17 C9 14 12 14 14 12 Z" fill="#2f8f46" />
        <path d="M16 12 C20 4 26 3 29 6 C26 7 26 10 28 12 C25 12 23 14 23 17 C21 14 18 14 16 12 Z" fill="#247538" />
        <circle cx="13" cy="13" r="3" fill="#d62828" />
        <circle cx="18" cy="13.5" r="3" fill="#c1121f" />
        <circle cx="15.5" cy="9.5" r="3" fill="#e63946" />
        <circle cx="12.2" cy="12" r="0.9" fill="#fff" opacity="0.7" />
      </svg>
      <svg class="esferas" viewBox="0 0 96 30" aria-hidden="true">
        <!-- La guirnalda y tres esferas colgando a distinto largo -->
        <path d="M0 3 Q24 10 48 4 T96 4" fill="none" stroke="#c9a227" stroke-width="1.4" />
        <line x1="22" y1="7" x2="22" y2="14" stroke="#c9a227" stroke-width="0.8" />
        <circle cx="22" cy="18" r="4.5" fill="#d62828" />
        <rect x="20.5" y="12.5" width="3" height="2" rx="0.5" fill="#c9a227" />
        <line x1="52" y1="4" x2="52" y2="18" stroke="#c9a227" stroke-width="0.8" />
        <circle cx="52" cy="22.5" r="5" fill="#e9c46a" />
        <rect x="50.5" y="16.5" width="3" height="2" rx="0.5" fill="#a07f1a" />
        <line x1="80" y1="4" x2="80" y2="10" stroke="#c9a227" stroke-width="0.8" />
        <circle cx="80" cy="14" r="4" fill="#2f8f46" />
        <rect x="78.5" y="9" width="3" height="2" rx="0.5" fill="#c9a227" />
        <circle cx="20.5" cy="16.5" r="1.2" fill="#fff" opacity="0.6" />
        <circle cx="50.2" cy="20.5" r="1.3" fill="#fff" opacity="0.6" />
        <circle cx="78.8" cy="12.5" r="1.1" fill="#fff" opacity="0.6" />
      </svg>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .acebo { position: absolute; top: 6px; left: 12px; width: 26px; height: 19px; transform: rotate(-12deg);
      filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.3)); }
    .esferas { position: absolute; top: 0; right: 10px; width: 96px; height: 30px; }
  `,
})
export class AdornoMarca {
  protected readonly temporada = esTemporadaNavidad();
}
