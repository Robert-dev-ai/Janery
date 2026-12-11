package ec.janery.contabilidad;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Una línea del libro contable, con la clave y el importe de su operación. */
record LineaHoja(Instant fecha, Long operacion, String linea, String concepto, BigDecimal importe, String quien, String clave,
        BigDecimal importeOperacion) {
}

/** Una fila de la hoja mientras se arma: lo que movió la caja y cuánto cambió cada otra línea. */
final class GrupoHoja {
    final Instant fecha;
    final Long operacion;
    final String clave;
    final BigDecimal importeOperacion;
    final List<LineaHoja> lineas = new ArrayList<>();
    BigDecimal entra = BigDecimal.ZERO.setScale(2);
    BigDecimal sale = BigDecimal.ZERO.setScale(2);
    final Map<String, BigDecimal> cuentas = new LinkedHashMap<>();

    GrupoHoja(LineaHoja primera) {
        this.fecha = primera.fecha();
        this.operacion = primera.operacion();
        this.clave = primera.clave();
        this.importeOperacion = primera.importeOperacion();
    }

    void sumar(LineaHoja l) {
        lineas.add(l);
        if (HojaDiarioArmado.CAJA.equals(l.linea())) {
            if (l.importe().signum() > 0) {
                entra = entra.add(l.importe());
            } else {
                sale = sale.add(l.importe().negate());
            }
        } else {
            cuentas.merge(l.linea(), l.importe(), BigDecimal::add);
        }
    }

    /**
     * Lo que describe la fila: la línea de la caja si la movió; si no, la de mayor importe. Si esa línea no es de una persona
     * (la entrega de un retiro), la persona sale de otra línea de la fila (su apartado).
     */
    LineaHoja principal() {
        LineaHoja p = lineas.stream().filter(l -> HojaDiarioArmado.CAJA.equals(l.linea())).findFirst()
                .orElseGet(() -> lineas.stream().max(Comparator.comparing(l -> l.importe().abs())).orElseThrow());
        if (p.quien() != null) {
            return p;
        }
        return lineas.stream().map(LineaHoja::quien).filter(java.util.Objects::nonNull).findFirst()
                .map(q -> new LineaHoja(p.fecha(), p.operacion(), p.linea(), p.concepto(), p.importe(), q, p.clave(), p.importeOperacion()))
                .orElse(p);
    }

    boolean vacio() {
        return entra.signum() == 0 && sale.signum() == 0 && cuentas.values().stream().allMatch(v -> v.signum() == 0);
    }

    Map<String, BigDecimal> cuentasSinCeros() {
        Map<String, BigDecimal> r = new LinkedHashMap<>();
        cuentas.forEach((k, v) -> {
            if (v.signum() != 0) {
                r.put(k, v);
            }
        });
        return r;
    }
}

/**
 * Arma las filas de la hoja del diario como las lleva el propietario en su Excel (11/12/2026): cada fila es lo que la persona
 * hizo, no cómo lo guarda el sistema.
 * <ul>
 * <li>Un cobro con dinero entra primero a la cuenta principal y de ahí se reparte. En la hoja, cada reparto es un ingreso
 * propio («Pago de crédito 16,25») y del depósito solo queda lo que se quedó en la cuenta.</li>
 * <li>Un retiro aparta el dinero al pedirse y sale de la caja al entregarse: es una sola fila, la de la entrega.</li>
 * </ul>
 * Los totales del mes no cambian: solo se cambia en qué fila se ve cada parte.
 */
final class HojaDiarioArmado {

    static final String CAJA = "1.1";
    static final String CUENTA_PRINCIPAL = "2.1";
    /** Depósito de un cobro a la cuenta de una persona (EjecucionPagos). */
    private static final Pattern DEPOSITO_COBRO = Pattern.compile("^pago-(\\d+)-persona-\\d+$");
    /** Cada destino del mismo cobro, pagado desde esa cuenta. */
    private static final Pattern REPARTO_COBRO = Pattern.compile("^pago-(\\d+)-\\d+$");
    /** La entrega de un retiro (RetiroService.confirmarEntrega). */
    private static final Pattern ENTREGA_RETIRO = Pattern.compile("^entrega-retiro-(\\d+)$");

    private HojaDiarioArmado() {
    }

    /**
     * @param lineas    del mes, en orden de fecha
     * @param apartados operación del apartado de cada retiro entregado → id de su solicitud
     */
    static List<GrupoHoja> agrupar(List<LineaHoja> lineas, Map<Long, Long> apartados) {
        // Las líneas de una operación van juntas; una línea sin operación es una fila por sí sola.
        Map<Object, GrupoHoja> porOperacion = new LinkedHashMap<>();
        for (int i = 0; i < lineas.size(); i++) {
            LineaHoja l = lineas.get(i);
            porOperacion.computeIfAbsent(l.operacion() == null ? "sin-" + i : l.operacion(), k -> new GrupoHoja(l)).sumar(l);
        }
        List<GrupoHoja> grupos = new ArrayList<>(porOperacion.values());
        unirRetiros(grupos, apartados);
        repartirCobros(grupos);
        grupos.removeIf(GrupoHoja::vacio);
        grupos.sort(Comparator.comparing((GrupoHoja g) -> g.fecha));
        return grupos;
    }

    /** El apartado de un retiro entregado se suma a la fila de su entrega, si la entrega es de este mes. */
    private static void unirRetiros(List<GrupoHoja> grupos, Map<Long, Long> apartados) {
        Map<Long, GrupoHoja> entregas = new HashMap<>();
        for (GrupoHoja g : grupos) {
            Matcher m = g.clave == null ? null : ENTREGA_RETIRO.matcher(g.clave);
            if (m != null && m.matches()) {
                entregas.put(Long.valueOf(m.group(1)), g);
            }
        }
        grupos.removeIf(g -> {
            Long solicitud = g.operacion == null ? null : apartados.get(g.operacion);
            GrupoHoja entrega = solicitud == null ? null : entregas.get(solicitud);
            if (entrega == null) {
                return false;
            }
            g.lineas.forEach(entrega::sumar);
            return true;
        });
    }

    /** El dinero de cada cobro pasa del depósito a sus repartos, en el orden en que se pagaron. */
    private static void repartirCobros(List<GrupoHoja> grupos) {
        Map<String, List<GrupoHoja>> depositos = new HashMap<>();
        for (GrupoHoja g : grupos) {
            Matcher m = g.clave == null ? null : DEPOSITO_COBRO.matcher(g.clave);
            if (m != null && m.matches() && g.entra.signum() > 0) {
                depositos.computeIfAbsent(m.group(1), k -> new ArrayList<>()).add(g);
            }
        }
        for (GrupoHoja reparto : grupos) {
            Matcher m = reparto.clave == null ? null : REPARTO_COBRO.matcher(reparto.clave);
            if (m == null || !m.matches() || reparto.importeOperacion == null || reparto.entra.signum() != 0 || reparto.sale.signum() != 0) {
                continue;
            }
            BigDecimal falta = reparto.importeOperacion;
            for (GrupoHoja deposito : depositos.getOrDefault(m.group(1), List.of())) {
                BigDecimal parte = falta.min(deposito.entra);
                if (parte.signum() <= 0) {
                    continue;
                }
                // El dinero entra a la caja en el reparto, no en el depósito; la cuenta principal ya no sube y baja.
                deposito.entra = deposito.entra.subtract(parte);
                deposito.cuentas.merge(CUENTA_PRINCIPAL, parte.negate(), BigDecimal::add);
                reparto.entra = reparto.entra.add(parte);
                reparto.cuentas.merge(CUENTA_PRINCIPAL, parte, BigDecimal::add);
                falta = falta.subtract(parte);
            }
        }
    }
}
