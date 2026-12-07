package ec.janery.recordatorio;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import lombok.RequiredArgsConstructor;

/** A quién recordarle hoy sus letras o aportes por WhatsApp. Para quien atiende la ventanilla. */
@RestController
@RequestMapping("/api/v1/admin/recordatorios")
@PreAuthorize("hasAuthority('SCOPE_GESTIONAR_CUENTAS')")
@RequiredArgsConstructor
public class RecordatorioController {

    private final RecordatorioService service;

    /** dias: las letras que vencen dentro de esos días (de 0 a 31), además de las ya vencidas. */
    @GetMapping
    public RecordatorioService.Recordatorios recordatorios(@RequestParam(defaultValue = "7") int dias) {
        return service.recordatorios(Math.max(0, Math.min(dias, 31)));
    }
}
