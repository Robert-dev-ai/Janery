# Registro de cambios

Lo que cambia en cada versión de Janery. Sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[Semantic Versioning](https://semver.org/lang/es/); la regla para elegir el número está en
[docs/commits-y-versiones.md](docs/commits-y-versiones.md).

## [Sin publicar]

## [0.24.0] - 2027-01-01

### Cambiado

- Pagar, más sencillo: cada cosa tiene su botón Agregar, que pone de un toque la letra o el mes que sigue. Abajo queda siempre
  a la vista el total con Continuar, donde se elige con qué dinero se paga, y al terminar sale el resumen del pago.
- Pagar: se puede completar un pago con una parte del saldo, de la cuenta principal o de un ahorro, y el resto por
  transferencia.
- Comprobantes: aceptan un PDF o cualquier foto, también las del iPhone, y en el celular se puede tomar la foto en el momento.
  Las fotos de más de 10 MB se reducen solas.
- Pagar: lo que no alcanza sale en gris.
- Panel del socio: el cuadro verde de cada sección ahora se cierra por los cuatro lados, con una línea más delgada. En administración no se usa.
- Pagar: ya no deja poner a un crédito más de lo que se debe, ni pagar un depósito con la misma cuenta a la que va.

## [0.23.0] - 2027-01-01

### Cambiado

- Área de socios: «Estado general» ahora es «Resumen caja», con el diseño nuevo y sin el fondo de reserva. El detalle de cada
  persona se abre en la misma ventana que las demás.
- Ventanas: la X para cerrar es más gruesa.
- Resumen caja: muestra las ganancias del año de todos los socios sumadas.
- Cartera de créditos: diseño nuevo, con menos texto; indica qué emergentes son de socios y cuáles de clientes.
- Ahorros y aportes, y Balance general: diseño nuevo. Las explicaciones salen por unos segundos al tocar la flechita junto al
  título, y en el balance los títulos de ganancias, gastos, activos, pasivos y capital van en negrita.
- Libro diario: diseño nuevo, abre con el mes en curso puesto y dice Ingresos y Egresos.
- Caja chica, en el área de socios: queda como resumen, con el saldo, los movimientos y el botón Pagar caja chica, que lleva a
  «Pagar». Recibir aportes en persona y registrar gastos solo están en la pantalla del cargo de caja chica.
- Mis cargos: diseño nuevo; en qué consiste cada cargo sale al tocar la flechita junto a su nombre.

## [0.22.0] - 2027-01-01

### Nuevo

- Ahorros: Depositar, Retirar y Crear ahorro quedan fijos arriba y abren una ventana. Depositar lleva a «Pagar» y Retirar a
  «Retirar dinero», con el ahorro y el importe ya puestos.
- Créditos: Pagar emergente, Pagar letras y Solicitar crédito, también fijos arriba y en ventanas. Los pagos siguen en
  «Pagar» con el crédito y el importe ya puestos.
- Al depositar, pagar o invertir se elige también con qué dinero: en «Pagar» solo queda adjuntar el comprobante o pulsar Pagar.
- Mi fondo personal: Pagar aportes, Invertir y Pagar caja chica, fijos arriba y en ventanas; rendimiento y ganancias del año.
- Ganancias: al retirarlas se elige si van a la cuenta principal o a los aportes personales.

### Cambiado

- Créditos y Ahorros: los botones dentro de cada uno abren la misma ventana, con ese crédito o ahorro ya elegido. Un ahorro
  también se puede pasar a la cuenta principal desde Retirar.
- Ahorros: cada ahorro sale plegado, con su saldo a la vista y el detalle al pulsar la flecha, como en Créditos.
- Mi fondo personal: los aportes mensuales y la caja chica son los del año; los mensuales de años anteriores se suman a los
  personales. El historial va en páginas de 20 y el fondo se ve sin esperarlo.
- Créditos: en el detalle, el valor de la letra va justo después de la fecha.
- Ahorros: el ahorro letras se despliega para ver lo que ahorra cada letra.
- Ahorros, Créditos y Mi fondo personal: una línea del mismo verde oscuro de los laterales separa cada sección, unida a la del costado.
- Ahorros y Créditos: menos texto. La tasa va junto al título, el interés para retirar sale una sola vez y los plazos se ven con «Ver plazos».

## [0.21.0] - 2027-01-01

### Cambiado

- Notificaciones: una sola campana en los dos paneles, con una sección personal y otra de los cargos que tiene la persona.
- Resumen del panel personal: más corto. Quedan los cuatro totales, con «Ver detallado», y los últimos movimientos. Las letras
  y los aportes mensuales atrasados salen en rojo en su tarjeta, solo cuando los hay.

### Corregido

- Aviso: al cambiar de panel ya no desaparece ni se ve por un momento el botón del parlante.

## [0.20.0] - 2027-01-01

### Nuevo

- Aviso de la presidencia: al publicarlo o cambiarlo se elige entre 5 tipos de letra, y el texto actual ya aparece
  escrito para corregirlo.

### Cambiado

- Aviso de la presidencia: la franja es más delgada.

## [0.19.2] - 2027-01-01

### Corregido

- Al abrir Janery ya no aparece la versión anterior guardada en el navegador: la nueva se abre sola, sin recargar.

### Cambiado

- Aviso de la presidencia: corre en una franja arriba de todo, a lo ancho de la pantalla.

## [0.19.1] - 2027-01-01

### Cambiado

- Diseño de Año Nuevo en lugar del de Navidad: confeti, fuegos artificiales al pulsar el botón de la cabecera, gorro de
  fiesta y el año junto a la marca. Se muestra del 26 de diciembre al 15 de enero.

## [0.19.0] - 2026-12-26

### Nuevo

- Emergente de cliente: se elige a 1, 2 o 3 meses al pedirlo; interés cada mes y capital en el último.
- Usuarios: la presidencia puede corregir el teléfono de una persona.

### Corregido

- Ventanilla: a un emergente de cliente ya entregado se le pueden agregar los meses 2 y 3 para cobrar su interés.
- Cartera de créditos: los emergentes de cliente muestran su interés y desgravamen por pagar, no solo la mora.
- Celular: vuelve a la cabecera el botón para cambiar entre el panel personal y el administrativo.
- Nieve: cada toque agrega 3 copos, no 35, y ya no pone lento el teléfono.
- Movimientos generales: un pago ya no sale dos veces, como depósito a la cuenta principal y como pago.

### Cambiado

- Aprobación de créditos: vota la presidencia; la vicepresidencia, solo si el crédito es del presidente.
- Créditos: cada crédito aparece resumido, con su letra primero, y se despliega al pulsarlo.
- Retiros: desde su cuenta, cada persona los pide solo a su banco; el efectivo se retira en la ventanilla.

## [0.18.1] - 2026-12-14

### Corregido

- El servicio de Render ya no se duerme por falta de visitas: la aplicación visita su propia dirección cada 5 minutos.

## [0.18.0] - 2026-12-13

### Nuevo

- Cartera de créditos: la tabla de emergentes muestra cuándo se entregó el dinero (cada retiro, en los cupos) y el
  vencimiento del emergente de cliente.
- Nieve de Navidad, gorrito sobre la foto de perfil y acebo junto a la marca del panel.
- Visor de documentos en la misma pestaña y documentos de crédito.

### Cambiado

- Libro diario como lo lleva el propietario: cada cobro es lo que se pagó y cada retiro una fila; lo que no mueve la
  caja entra y sale por el mismo monto; reserva y ganancias plegadas; quién y cuándo, al pulsar.
- Fechas en formato dd/MM/yyyy.

### Corregido

- Libro diario: los aportes de un cobro también cuentan como ingreso.
- Celular: la cabecera ya no ensancha la página.

## [0.17.0] - 2026-12-11

### Nuevo

- WhatsApp a un clic: comprobantes en PDF, avisos, recordatorios y estado de cuenta.

### Corregido

- Sin avisos de métodos obsoletos en el backend.

## [0.16.1] - 2026-12-06

### Cambiado

- Se quitan las rutas de datos anteriores; Pagar muestra el total por pagar.

## [0.16.0] - 2026-12-06

### Nuevo

- Ventanilla con todos los trámites, libro diario como hoja y menú más simple.

## [0.15.3] - 2026-12-06

### Corregido

- GitHub visita el servidor cada 10 minutos para que no se duerma.

## [0.15.2] - 2026-11-29

### Corregido

- El logo lleva al inicio del panel y la rueda del ratón ya no cambia importes.

## [0.15.1] - 2026-11-29

### Nuevo

- Estado de caja descargable en Excel para Presidencia y Tesorería, con el libro diario del mes.
- La ventanilla muestra en qué se va cada pago.

### Cambiado

- Pantallas más rápidas.
- El emergente cobra primero sus cargos.

## [0.2.0] - 2026-11-02

### Nuevo

- Primera versión completa: acceso, comprobantes, aprobación conjunta y simulador.

[Sin publicar]: https://github.com/Robert-dev-ai/Janery/compare/v0.19.0...HEAD
[0.19.0]: https://github.com/Robert-dev-ai/Janery/compare/v0.18.1...v0.19.0
[0.18.1]: https://github.com/Robert-dev-ai/Janery/compare/v0.18.0...v0.18.1
[0.18.0]: https://github.com/Robert-dev-ai/Janery/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/Robert-dev-ai/Janery/compare/v0.16.1...v0.17.0
[0.16.1]: https://github.com/Robert-dev-ai/Janery/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/Robert-dev-ai/Janery/compare/v0.15.3...v0.16.0
[0.15.3]: https://github.com/Robert-dev-ai/Janery/compare/v0.15.2...v0.15.3
[0.15.2]: https://github.com/Robert-dev-ai/Janery/compare/v0.15.1...v0.15.2
[0.15.1]: https://github.com/Robert-dev-ai/Janery/compare/v0.2.0...v0.15.1
[0.2.0]: https://github.com/Robert-dev-ai/Janery/releases/tag/v0.2.0
