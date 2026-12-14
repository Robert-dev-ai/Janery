package ec.janery.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.annotation.EnableScheduling;

class MantenerDespiertoTest {

    @EnableScheduling
    static class ConTareas {
    }

    private final ApplicationContextRunner contexto = new ApplicationContextRunner()
            .withUserConfiguration(ConTareas.class, MantenerDespierto.class);
    private final List<String> visitas = new CopyOnWriteArrayList<>();
    private volatile int codigo = 200;
    private HttpServer servidor;
    private String direccion;

    @BeforeEach
    void abrir() throws Exception {
        servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        servidor.createContext("/", pedido -> {
            visitas.add(pedido.getRequestURI().getPath());
            pedido.sendResponseHeaders(codigo, -1);
            pedido.close();
        });
        servidor.start();
        direccion = "http://127.0.0.1:" + servidor.getAddress().getPort();
    }

    @AfterEach
    void cerrar() {
        servidor.stop(0);
    }

    @Test
    void visitaLaDireccionDeEstado() {
        contexto.withPropertyValues("RENDER_EXTERNAL_URL=" + direccion).run(c -> {
            assertThat(c).hasNotFailed();
            c.getBean(MantenerDespierto.class).visitar().join();
            assertThat(visitas).containsExactly("/api/v1/public/estado");
        });
    }

    @Test
    void unFalloNoInterrumpeLasVisitas() {
        var despierto = new MantenerDespierto(direccion);
        codigo = 403;
        assertThatCode(() -> despierto.visitar().join()).doesNotThrowAnyException();
        servidor.stop(0);
        assertThatCode(() -> despierto.visitar().join()).doesNotThrowAnyException();
    }

    @Test
    void noExisteFueraDeRenderNiEnElSimulador() {
        contexto.run(c -> assertThat(c).doesNotHaveBean(MantenerDespierto.class));
        contexto.withPropertyValues("RENDER_EXTERNAL_URL=" + direccion, "spring.profiles.active=simulacion")
                .run(c -> assertThat(c).doesNotHaveBean(MantenerDespierto.class));
    }
}
