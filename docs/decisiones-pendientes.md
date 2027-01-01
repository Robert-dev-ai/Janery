# Janery — decisiones pendientes

Claude no debe inventar respuestas a estos puntos. Puede preparar estructuras extensibles, pero no implementar fórmulas o permisos no definidos.

## Resueltas por el propietario (30/10/2026)

- Pago de apertura: efectivo o transferencia.
- Registro y perfil: datos básicos (correo y contraseña; nombres, apellidos, identificación, teléfono y dirección).
- Presidente: el propietario, con todos los permisos. Los demás cargos recibirán permisos por versiones.
- Zona horaria de negocio: Ecuador (`America/Guayaquil`).
- Tasas, encajes, plazos y ahorros: valores provisionales editables desde el CMS. Fórmulas en `reglas-negocio.md`, sección 10.
- Mora y pagos parciales: se dejaron para después y ya están definidos (ver «Resueltas después»).

## Resueltas después (revisado el 01/01/2027)

El detalle está en `reglas-negocio.md`, en la sección indicada:

- Campos del registro y del perfil, y datos para crédito (secciones 13 y 16).
- Interés, letra, redondeo del ahorro letras y pagos parciales de los créditos a letras (secciones 10 y 16).
- Pagos adelantados y precancelación (sección 13). Mora de clientes: USD 0,01 por día (sección 15).
- Emergente de cliente a 1, 2 o 3 meses, sus cuotas y su pago anticipado (sección 10).
- Ahorro normal, plazos fijos disponibles e interés de la cuenta principal (secciones 15 y 22).
- Reparto de ganancias al momento, pérdidas, retiro de ganancias y venta de capital (secciones 11 y 14).
- Quién aprueba los créditos: presidencia, tesorería y comité de crédito; la vicepresidencia, solo los del presidente
  (sección 16).

## Necesario antes de publicar con datos reales

- Recuperar la contraseña por correo: hoy la atiende la presidencia (ver reglas, sección 16).
- Verificación de correo. El límite de intentos ya existe: 3 contraseñas incorrectas bloquean el acceso.
- Contraseña fuerte de PostgreSQL y usuario propio de la aplicación.
- Actualizar Spring Boot: revisar si 3.5 sigue recibiendo soporte.
- Respaldos automáticos fuera de la computadora. El control de versiones (Git y GitHub, con CI) ya existe, y `respaldo.ps1` hace el respaldo manual.
- Separar los datos reales de la rama de desarrollo de Neon (hoy la rama `development` tiene los datos reales y `production` está vacía).
- Decidir si el simulador copia los datos personales tal cual o anonimizados.

## Criterios de implementación aplicados, a confirmar por el propietario

- Informes en CSV, con punto y coma y coma decimal para abrirlos en Excel. Sin PDF en esta versión.
- Las áreas de trabajo muestran las funciones que concede cada permiso; los cargos sin permisos aparecen vacíos hasta que se les asignen.

- Quien tenga `GESTIONAR_CUENTAS` confirma que recibió el pago; hasta entonces la cuenta queda `PENDIENTE_PAGO` y no se contabiliza nada.
- Depósitos y retiros de la cuenta principal los registra ese mismo permiso, y entran o salen de la caja principal.
- Número de cuenta: `JAN-000001`, secuencial.
- Cierre: exige saldo cero y que se confirme la devolución del depósito. Los USD 5 no pasan por la caja principal.
- Sin verificación de correo ni de identidad en esta versión.

Además, `reglas-negocio.md` marca como «pendientes de confirmación» los criterios que puso el desarrollo en cada sección.

## 1. Registro y cuenta
- Verificación de identidad, correo o teléfono.
- Cierre de cuenta: existe uno simple; detalles adicionales pendientes.

## 2. Créditos a letras
- Confirmar o cambiar las tasas, encajes y plazos provisionales por modalidad y perfil.
- Confirmar el desgravamen fijo sobre el capital sacado.
- Confirmar los criterios de la mora: por letra, cobrada al final y con la tasa fijada al aprobar.
- Refinanciación.

## 3. Emergentes
- Cliente: confirmar que lo pagado de más abona al capital y recalcula los meses que aún no empiezan, y cómo se cobra un
  mes agregado en la ventanilla.
- Cupo de socio: hoy no tiene fecha de vencimiento; confirmar si se queda así, y definir la suspensión.
- Promociones: confirmar fechas y horas exactas de apertura y cierre, y el tratamiento de solicitudes iniciadas al final
  del mes.

## 4. Ahorros
- Confirmar las tasas provisionales de plazo fijo (5,5 %, 6 %, 6,5 %, 7 % y 8 % anual).
- Excepciones o penalización de retiro anticipado de plazo fijo; hoy no se puede retirar antes de vencer.

## 5. Socios, participación y resultados
- Confirmar los criterios del desarrollo de las secciones 11 y 14 de las reglas.
- **Por hacer, pedido del propietario (01/01/2027) — ganancias no retiradas:** el socio que está al día las retira del 1 al 31 de
  enero; si no, pasan solas a sus aportes personales. La pantalla ya lo explica al pulsar Retirar, pero el sistema aún no
  cierra el plazo ni hace el paso. Definir: si el que no está al día también las pasa o primero se descuenta lo que debe, y qué
  ocurre si el presidente no autorizó a tiempo.
- **Por hacer, el propietario definirá cambios (01/01/2027) — deudas atrasadas:** al pagar aportes y caja chica solo se ofrecen los
  meses del año en curso, así que un mes atrasado del año anterior se avisa pero no se puede elegir.
- Reglas futuras de admisión y salida de socios. Ya existe el aporte inicial mínimo para hacerse socio.
- Fondo de reserva: ver la sección 9.

## 6. Roles
- Funciones y permisos de los cargos que aún no los tienen definidos.
- Quién aprueba los cambios de parámetros.
- Separación de funciones, suplencias y conflictos de interés, salvo el voto de los créditos del presidente, ya resuelto.

## 7. Informes y control
- Informes obligatorios y periodicidad.
- Retención de datos y respaldos.

## 9. Fondo de reserva institucional (propuesta del 26/11/2026, a decidir en la reunión)

Nada de esto está implementado. Hoy el 10 % de cada ingreso va a la reserva al momento, la reserva no paga gastos ni se
reparte, y su dinero está en la caja principal y se presta (ver reglas, secciones 11 y 14).

Ya decidido por el propietario:

- Se sigue separando el 10 % en cada ganancia, no una vez al mes: así el socio no ve un descuento grande al cerrar.
- Los ahorros, depósitos, encajes, desgravamen y aportes no cuentan como ingreso.

Propuesto, pendiente de aprobar:

- **Ganancias de la reserva:** que reciba su parte de todas las ganancias según su saldo, como un socio más (ejemplo:
  reserva $1.000 y socios $9.000; de $100 de intereses recibe $10 + $9). Si no se aprueba, queda como hoy. Idea: un
  interruptor en el CMS, auditado y sin efecto retroactivo, para no tener que elegir ya.
- **Dónde está la reserva:** mostrar cuánto está prestado en créditos y cuánto en su propia cuenta. Pasa poco a poco a esa
  cuenta, que ya no se presta y está pensada para invertir en bolsa y tener liquidez en un día. Lo que gane es todo suyo.
- **Aviso al presidente:** al cerrar cada mes, con lo que falta pasar a la cuenta propia; él decide cuánto se mueve.
- **Cierre mensual:** el último día a las 23:59:59 (Ecuador). El mes queda bloqueado y lo que se pague después, aunque sea
  de un mes anterior, se registra en el mes en que se paga.
- **Informe mensual para los socios:** ingresos, gastos y resultado del mes; reserva (lo que recibió, lo que ganó, saldo y
  dónde está); evolución del fondo de cada socio.
- **Pérdidas:** al cierre anual, el presidente decide si usa la reserva para cubrirlas y cuánto, como máximo la pérdida.
  Cambia la regla actual de que la reserva no se devuelve.
- **Pantalla de la reserva:** saldo actualizado e historial de movimientos.
- **Normativa:** confirmar con la SEPS o un contador lo que aplica a cajas de ahorro. En cooperativas la reserva legal se
  forma de los excedentes, no de los ingresos brutos.

Orden propuesto: cuenta propia e historial; interruptor de ganancias; cierre mensual con bloqueo y aviso; informe mensual;
uso de la reserva en el cierre anual.

## 10. Automatizar mensajes y notificaciones (conversado el 16/12/2026, sin decidir)

Hoy los mensajes de WhatsApp se envían a un clic: Janery abre el chat con el texto escrito y quien atiende pulsa enviar
(decisión del 06/12/2026: sin envío automático ni servicio de pago). Nada de lo siguiente está implementado.

Opciones vistas:

- **API oficial de WhatsApp (Meta Cloud API):** la única forma de escribirle por WhatsApp a cualquier socio de forma
  automática y sin riesgo. Cobra centavos por mensaje, necesita plantillas aprobadas por Meta (recordatorios, recibos,
  avisos de crédito) y una cuenta de empresa verificada. Se llamaría desde el backend con una tarea programada; n8n no
  hace falta, porque los límites y el costo los pone WhatsApp y no la herramienta. Cambia la decisión de no pagar.
- **Bot de Telegram:** oficial, gratis y sin riesgo de bloqueo. Sirve para los avisos a quien atiende (solicitudes
  nuevas, pagos, resumen diario) y, de forma opcional, para los socios que lo acepten: cada uno pulsa «Iniciar» una vez
  desde un botón en Janery que vincula su cuenta. Los demás siguen con WhatsApp a un clic.
- **Descartadas:** APIs no oficiales de WhatsApp (Evolution, WAHA, Baileys), porque WhatsApp puede bloquear el número;
  CallMeBot, porque solo envía a quien lo activó y un tercero vería los saldos.

Propuesta: Telegram para los avisos internos y como canal opcional de los socios, sin tocar el WhatsApp a un clic.
Pendiente que el propietario decida si se agrega Telegram y si se aprueba el gasto de la API oficial de Meta.

## 8. Nota de alcance
El cierre de cuenta, admisión/salida de socios y aplicación de ahorro letras/encaje a última cuota deben mantenerse simples en primera versión. No desarrollar flujos complejos anticipadamente.
