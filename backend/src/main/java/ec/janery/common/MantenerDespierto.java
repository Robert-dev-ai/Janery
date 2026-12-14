package ec.janery.common;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * El plan gratuito de Render apaga el servicio tras 15 minutos sin visitas: la aplicación visita su propia dirección
 * pública para que no ocurra. Solo existe en Render, que define RENDER_EXTERNAL_URL, y no en el simulador, que gastaría
 * las mismas horas gratuitas. La dirección de estado no consulta la base: Neon sigue suspendiéndose.
 */
@Component
@Profile("!simulacion")
@ConditionalOnProperty("RENDER_EXTERNAL_URL")
class MantenerDespierto {

    private static final Logger log = LoggerFactory.getLogger(MantenerDespierto.class);

    /** Cinco minutos: aunque falle una visita, la siguiente llega antes de los 15. */
    private static final long CADA_MS = 5 * 60 * 1000L;

    private final HttpClient cliente = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final HttpRequest visita;

    MantenerDespierto(@Value("${RENDER_EXTERNAL_URL}") String direccion) {
        visita = HttpRequest.newBuilder(URI.create(direccion + "/api/v1/public/estado"))
                .timeout(Duration.ofSeconds(30))
                .build();
    }

    /** No espera la respuesta: el hilo de tareas es uno solo y también envía el latido de los eventos en vivo. */
    @Scheduled(initialDelay = CADA_MS, fixedRate = CADA_MS)
    CompletableFuture<Void> visitar() {
        return cliente.sendAsync(visita, HttpResponse.BodyHandlers.discarding()).handle((respuesta, error) -> {
            if (error != null) {
                log.warn("No se pudo visitar la dirección pública: {}", error.toString());
            } else if (respuesta.statusCode() != 200) {
                log.warn("La dirección pública respondió {} a la visita", respuesta.statusCode());
            }
            return null;
        });
    }
}
