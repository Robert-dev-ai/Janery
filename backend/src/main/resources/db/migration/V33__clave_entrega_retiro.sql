-- El libro diario muestra cada retiro en una sola fila, la de su entrega (pedido del propietario, 11/12/2026). Desde ahora
-- la entrega se guarda con la clave 'entrega-retiro-<solicitud>'. Las ya entregadas se enlazan aquí con su operación: la
-- salida de la caja del mismo importe, en los segundos en que se resolvió la solicitud. Solo si la pareja es única; si
-- no, la entrega queda como estaba y en el diario sigue en dos filas.
WITH candidatos AS (
    SELECT s.id AS solicitud, o.id AS operacion
    FROM solicitudes_retiro s
    JOIN operaciones_financieras o
      ON o.tipo = 'RETIRO' AND o.clave_idempotencia IS NULL AND o.importe = s.importe + s.costo
     AND abs(extract(epoch FROM (o.creado_en - s.resuelta_en))) < 5
    WHERE s.estado = 'ENTREGADA'
), unicos AS (
    SELECT solicitud, operacion FROM candidatos c
    WHERE (SELECT count(*) FROM candidatos x WHERE x.solicitud = c.solicitud) = 1
      AND (SELECT count(*) FROM candidatos x WHERE x.operacion = c.operacion) = 1
)
UPDATE operaciones_financieras o SET clave_idempotencia = 'entrega-retiro-' || u.solicitud
FROM unicos u WHERE o.id = u.operacion;
