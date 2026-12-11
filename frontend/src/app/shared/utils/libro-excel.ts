/**
 * Lee los libros de Excel que arma el backend (LibroExcel.java) para mostrarlos en pantalla sin descargarlos. No es un lector
 * de Excel general: entiende textos en línea, números y los estilos de ese libro, que es lo único que la aplicación genera.
 */

/** Índices de estilo de LibroExcel.Estilo. */
export type EstiloCelda = 'normal' | 'encabezado' | 'dinero' | 'total' | 'titulo' | 'negrita' | 'numero' | 'subtitulo';

const ESTILOS: EstiloCelda[] = ['normal', 'encabezado', 'dinero', 'total', 'titulo', 'negrita', 'numero', 'subtitulo'];

export interface CeldaLibro {
  texto: string;
  estilo: EstiloCelda;
  numero: boolean;
}

export interface HojaLibro {
  nombre: string;
  filas: CeldaLibro[][];
}

const DINERO = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });

export async function leerLibro(archivo: Blob): Promise<HojaLibro[]> {
  const partes = await descomprimir(await archivo.arrayBuffer());
  const xml = (ruta: string) => new DOMParser().parseFromString(partes.get(ruta) ?? '', 'application/xml');
  const nombres = Array.from(xml('xl/workbook.xml').getElementsByTagName('sheet')).map((s) => s.getAttribute('name') ?? '');
  return nombres.map((nombre, i) => ({ nombre, filas: filasDe(xml(`xl/worksheets/sheet${i + 1}.xml`)) }));
}

function filasDe(hoja: Document): CeldaLibro[][] {
  return Array.from(hoja.getElementsByTagName('row')).map((fila) => {
    const celdas: CeldaLibro[] = [];
    for (const c of Array.from(fila.getElementsByTagName('c'))) {
      const columna = indiceColumna(c.getAttribute('r') ?? 'A');
      while (celdas.length < columna) {
        celdas.push({ texto: '', estilo: 'normal', numero: false });
      }
      const estilo = ESTILOS[Number(c.getAttribute('s') ?? 0)] ?? 'normal';
      const v = c.getElementsByTagName('v')[0]?.textContent;
      if (c.getAttribute('t') === 'inlineStr') {
        celdas.push({ texto: c.getElementsByTagName('t')[0]?.textContent ?? '', estilo, numero: false });
      } else if (v != null) {
        const n = Number(v);
        const esDinero = estilo === 'dinero' || estilo === 'total';
        celdas.push({ texto: esDinero ? DINERO.format(n) : n.toLocaleString('es-EC'), estilo, numero: true });
      } else {
        celdas.push({ texto: '', estilo, numero: false });
      }
    }
    return celdas;
  });
}

/** "C12" → 2. */
export function indiceColumna(ref: string): number {
  let n = 0;
  for (const letra of ref.replace(/\d+$/, '')) {
    n = n * 26 + (letra.charCodeAt(0) - 64);
  }
  return n - 1;
}

/** Lee un ZIP con el directorio central: el libro viene comprimido con deflate o guardado tal cual. */
async function descomprimir(datos: ArrayBuffer): Promise<Map<string, string>> {
  const vista = new DataView(datos);
  let fin = datos.byteLength - 22;
  while (fin >= 0 && vista.getUint32(fin, true) !== 0x06054b50) {
    fin--;
  }
  if (fin < 0) {
    throw new Error('El archivo no es un libro de Excel');
  }
  const total = vista.getUint16(fin + 10, true);
  let p = vista.getUint32(fin + 16, true);
  const texto = new TextDecoder();
  const partes = new Map<string, string>();
  for (let i = 0; i < total; i++) {
    const metodo = vista.getUint16(p + 10, true);
    const comprimido = vista.getUint32(p + 20, true);
    const largoNombre = vista.getUint16(p + 28, true);
    const largoExtra = vista.getUint16(p + 30, true);
    const largoComentario = vista.getUint16(p + 32, true);
    const local = vista.getUint32(p + 42, true);
    const nombre = texto.decode(new Uint8Array(datos, p + 46, largoNombre));
    const inicio = local + 30 + vista.getUint16(local + 26, true) + vista.getUint16(local + 28, true);
    const bytes = new Uint8Array(datos, inicio, comprimido);
    partes.set(nombre, texto.decode(metodo === 0 ? bytes : await inflar(bytes)));
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return partes;
}

async function inflar(bytes: Uint8Array): Promise<Uint8Array> {
  const flujo = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}
