package ec.janery.credito;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

final class Entidades {

    private Entidades() {
    }

    @Entity(name = "Credito")
    @Table(name = "creditos")
    @Getter
    @Setter
    @NoArgsConstructor
    static class Credito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long personaId;
        private Instant precanceladoEn;
        private String familia;
        private String modalidad;
        private String perfil;
        private String estado;
        private BigDecimal importe = BigDecimal.ZERO;
        private Integer plazoMeses;
        private BigDecimal tasaInteres;
        private BigDecimal tasaDesgravamen;
        private String unidadTasa;
        private BigDecimal porcentajeEncaje;
        /** Null en los créditos sin cobro de suministros: emergentes, cupos y los anteriores a Janery. */
        private BigDecimal porcentajeSuministros;
        private BigDecimal capitalPendiente = BigDecimal.ZERO;
        private BigDecimal interesAcumulado = BigDecimal.ZERO;
        private BigDecimal desgravamenAcumulado = BigDecimal.ZERO;
        private LocalDate ultimoDevengo;
        private Integer anioPromocion;
        private LocalDate fechaInicio;
        private String motivoRechazo;
        private Instant finalizadoEn;
        private Instant creadoEn;
        private String origenEncaje;
        private Long ahorroEncajeId;
        private BigDecimal tasaMora = BigDecimal.ZERO;
        private String claveSolicitud;
        /** Registrado con sus condiciones originales: ya existía antes de usar Janery. */
        private boolean existente;

        /** Cupo de socio, general o de promoción: sin letras, devenga cargos por día sobre el capital pendiente. */
        boolean esLinea() {
            return "EMERGENTE_SOCIO".equals(familia) || "EMERGENTE_ESTACIONAL".equals(familia);
        }

        /** Decisión del propietario (26/12/2026): el emergente de cliente dura 1, 2 o 3 meses. */
        static final int MESES_EMERGENTE = 3;

        /**
         * Para los emergentes de una sola cuota, como los anteriores a elegir los meses al pedirlos. Solo cuando terminó el
         * mes en curso y todavía debe capital: así no se cobra un mes que no empezó.
         */
        boolean admiteOtroMes(CuotaCredito cuota, LocalDate hoy) {
            return "EMERGENTE_CLIENTE".equals(familia) && "ACTIVO".equals(estado) && plazoMeses < MESES_EMERGENTE
                    && cuota.getNumero() == 1 && cuota.getCapital().signum() > 0 && capitalPendiente.signum() > 0 && !hoy.isBefore(cuota.getVencimiento());
        }

        /**
         * Un mes de un emergente de cliente solo se cobra si ya empezó: quien paga todo antes no paga los que faltan. Una
         * letra de otro crédito se debe siempre.
         */
        boolean seCobra(CuotaCredito cuota, LocalDate hoy) {
            return !"EMERGENTE_CLIENTE".equals(familia) || cuota.getNumero() == 1
                    || hoy.isAfter(fechaInicio.plusMonths(cuota.getNumero() - 1L));
        }

        /** Lo que falta para saldar esa cuota hoy: de un mes que no empieza, solo su capital. */
        BigDecimal deudaDe(CuotaCredito cuota, LocalDate hoy) {
            return seCobra(cuota, hoy) ? cuota.deuda(hoy, tasaMora) : cuota.getCapital().subtract(cuota.getCapitalPagado());
        }

        /** Interés de otro mes de un emergente de cliente: su misma tasa, sobre el capital que aún debe. */
        BigDecimal interesDeUnMes() {
            return CalculadoraCredito.porcentaje(capitalPendiente, tasaInteres);
        }

        BigDecimal desgravamenDeUnMes() {
            return CalculadoraCredito.porcentaje(capitalPendiente, tasaDesgravamen);
        }

        /** Interés de una línea hasta hoy, con lo aún no guardado. Sin redondear: se redondea al mostrar o cobrar. */
        BigDecimal interesHasta(LocalDate hoy) {
            return interesAcumulado.add(CalculadoraCredito.devengo(capitalPendiente, tasaInteres, diasSinDevengar(hoy)));
        }

        BigDecimal desgravamenHasta(LocalDate hoy) {
            return desgravamenAcumulado.add(CalculadoraCredito.devengo(capitalPendiente, tasaDesgravamen, diasSinDevengar(hoy)));
        }

        /** Guarda los cargos de una línea hasta hoy. Va antes de cambiar el capital o las tasas: lo devengado conserva los suyos. */
        void devengar(LocalDate hoy) {
            if (diasSinDevengar(hoy) > 0) {
                interesAcumulado = interesHasta(hoy);
                desgravamenAcumulado = desgravamenHasta(hoy);
                ultimoDevengo = hoy;
            }
        }

        private long diasSinDevengar(LocalDate hoy) {
            return Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(ultimoDevengo, hoy));
        }
    }

    /** Un retiro del cupo de socio, en espera de aprobación. */
    @Entity(name = "SolicitudCupo")
    @Table(name = "solicitudes_cupo")
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    static class SolicitudCupo {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long personaId;
        private BigDecimal importe;
        private String promocion;
        private String estado;
        private String motivo;
        private String clave;
        private Long resueltaPor;
        private Instant resueltaEn;
        private Instant creadoEn;
    }

    @Entity(name = "CuotaCredito")
    @Table(name = "cuotas_credito")
    @Getter
    @Setter
    @NoArgsConstructor
    static class CuotaCredito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private Integer numero;
        private LocalDate vencimiento;
        private BigDecimal capital;
        private BigDecimal ahorroLetras;
        private BigDecimal fondoDesgravamen;
        private BigDecimal interes;
        private BigDecimal total;
        private BigDecimal capitalPagado = BigDecimal.ZERO;
        private BigDecimal interesPagado = BigDecimal.ZERO;
        private BigDecimal desgravamenPagado = BigDecimal.ZERO;
        private BigDecimal ahorroPagado = BigDecimal.ZERO;
        private BigDecimal moraPagada = BigDecimal.ZERO;
        private LocalDate moraHasta;
        private Instant pagadaEn;

        CuotaCredito(Long creditoId, Integer numero, LocalDate vencimiento, BigDecimal capital, BigDecimal ahorroLetras,
                BigDecimal fondoDesgravamen, BigDecimal interes, BigDecimal total) {
            this.creditoId = creditoId;
            this.numero = numero;
            this.vencimiento = vencimiento;
            this.capital = capital;
            this.ahorroLetras = ahorroLetras;
            this.fondoDesgravamen = fondoDesgravamen;
            this.interes = interes;
            this.total = total;
        }

        BigDecimal pagado() {
            return capitalPagado.add(interesPagado).add(desgravamenPagado).add(ahorroPagado);
        }

        BigDecimal pendiente() {
            return total.subtract(pagado());
        }

        /** Otro mes de un emergente de cliente: suma sus cargos y vence al terminar ese mes. */
        void agregarMes(BigDecimal masInteres, BigDecimal masDesgravamen, LocalDate nuevoVencimiento) {
            interes = interes.add(masInteres);
            fondoDesgravamen = fondoDesgravamen.add(masDesgravamen);
            total = total.add(masInteres).add(masDesgravamen);
            vencimiento = nuevoVencimiento;
        }

        /** Cambia los cargos de un mes de emergente que aún no empieza. */
        void cambiarCargos(BigDecimal nuevoInteres, BigDecimal nuevoDesgravamen) {
            interes = nuevoInteres;
            fondoDesgravamen = nuevoDesgravamen;
            total = capital.add(ahorroLetras).add(nuevoInteres).add(nuevoDesgravamen);
        }

        /** Días de atraso: corren desde el vencimiento hasta que se paga lo que no es mora. */
        long diasAtraso(LocalDate hoy) {
            if (pagadaEn != null) {
                return 0;
            }
            return Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(vencimiento, moraHasta != null ? moraHasta : hoy));
        }

        BigDecimal moraPendiente(LocalDate hoy, BigDecimal tasa) {
            return tasa.multiply(BigDecimal.valueOf(diasAtraso(hoy))).setScale(2, java.math.RoundingMode.HALF_UP)
                    .subtract(moraPagada).max(BigDecimal.ZERO);
        }

        /**
         * En qué se va un pago de esta cuota; lo usan el cobro y su vista previa. Definido por el propietario: en letras,
         * capital, desgravamen, interés y ahorro letras; en el emergente de cliente (29/11/2026), interés, desgravamen y
         * capital. La mora va al final.
         */
        Aplicacion repartir(BigDecimal monto, boolean cargosPrimero) {
            BigDecimal faltaCapital = capital.subtract(capitalPagado);
            BigDecimal faltaInteres = interes.subtract(interesPagado);
            BigDecimal faltaDesgravamen = fondoDesgravamen.subtract(desgravamenPagado);
            BigDecimal resto = monto;
            BigDecimal aCapital = BigDecimal.ZERO;
            BigDecimal aInteres = BigDecimal.ZERO;
            BigDecimal aDesgravamen;
            if (cargosPrimero) {
                aInteres = resto.min(faltaInteres);
                resto = resto.subtract(aInteres);
                aDesgravamen = resto.min(faltaDesgravamen);
                resto = resto.subtract(aDesgravamen);
                aCapital = resto.min(faltaCapital);
                resto = resto.subtract(aCapital);
            } else {
                aCapital = resto.min(faltaCapital);
                resto = resto.subtract(aCapital);
                aDesgravamen = resto.min(faltaDesgravamen);
                resto = resto.subtract(aDesgravamen);
                aInteres = resto.min(faltaInteres);
                resto = resto.subtract(aInteres);
            }
            BigDecimal aAhorro = resto.min(ahorroLetras.subtract(ahorroPagado));
            return new Aplicacion(aCapital, aInteres, aDesgravamen, aAhorro, resto.subtract(aAhorro));
        }

        /** Lo que falta para saldar la letra hoy: su parte sin pagar y la mora que lleva. */
        BigDecimal deuda(LocalDate hoy, BigDecimal tasaMora) {
            return pendiente().add(moraPendiente(hoy, tasaMora));
        }
    }

    /** Cuánto de un pago va a cada concepto. */
    record Aplicacion(BigDecimal capital, BigDecimal interes, BigDecimal desgravamen, BigDecimal ahorroLetras, BigDecimal mora) {
    }

    @Entity(name = "DesembolsoCredito")
    @Table(name = "desembolsos_credito")
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    static class DesembolsoCredito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private Long operacionId;
        private BigDecimal importe;
        private Instant creadoEn;
    }

    @Entity(name = "PagoCredito")
    @Table(name = "pagos_credito")
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    static class PagoCredito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private Long cuotaId;
        private Long operacionId;
        private BigDecimal importe;
        private Instant creadoEn;
    }

    @Entity(name = "DetallePago")
    @Table(name = "detalles_pago")
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    static class DetallePago {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long pagoId;
        private String concepto;
        private BigDecimal importe;
    }

    @Entity(name = "EncajeCredito")
    @Table(name = "encajes_credito")
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    static class EncajeCredito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private Long operacionId;
        private BigDecimal importe;
        private Instant pagadoEn;
        private Instant devueltoEn;
    }

    /** Lo cobrado por suministros al inicio de un crédito a letras: no se devuelve, es ganancia. */
    @Entity(name = "SuministroCredito")
    @Table(name = "suministros_credito")
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    static class SuministroCredito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private Long operacionId;
        private BigDecimal importe;
        private Instant creadoEn;
    }

    @Entity(name = "AhorroLetrasCredito")
    @Table(name = "ahorro_letras_credito")
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    static class AhorroLetrasCredito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private BigDecimal saldo;
        private Instant liberadoEn;
    }

    @Entity(name = "MovimientoAhorroLetras")
    @Table(name = "movimientos_ahorro_letras")
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    static class MovimientoAhorroLetras {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long creditoId;
        private Long cuotaId;
        private String tipo;
        private BigDecimal importe;
        private Instant creadoEn;
    }
}
