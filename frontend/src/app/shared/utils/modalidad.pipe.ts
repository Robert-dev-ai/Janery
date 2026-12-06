import { Pipe, PipeTransform } from '@angular/core';

import { nombreModalidad } from './etiquetas';

/** Modalidad legible en plantillas: {{ c.modalidad | modalidad }} → «Inversión». Vacío si no tiene. */
@Pipe({ name: 'modalidad' })
export class ModalidadPipe implements PipeTransform {
  transform(codigo: string | null | undefined): string {
    return nombreModalidad(codigo);
  }
}
