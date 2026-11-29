import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withNavigationErrorHandler, withPreloading } from '@angular/router';

import { routes } from './app.routes';
import { AuthService } from './core/auth/auth';
import { authInterceptor } from './core/auth/auth.interceptor';
import { cacheInterceptor } from './core/services/cache-lecturas';
import { PrecargaConSesion } from './core/services/precarga';
import { recargarSiHayVersionNueva } from './core/services/version-nueva';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Tras abrir la primera pantalla, descarga en segundo plano las que puede usar: ver PrecargaConSesion.
    provideRouter(routes, withPreloading(PrecargaConSesion), withNavigationErrorHandler((e) => recargarSiHayVersionNueva(e))),
    // La caché va primero: si renovar el token repite la petición, guarda solo la respuesta final.
    provideHttpClient(withInterceptors([cacheInterceptor, authInterceptor])),
    provideAppInitializer(() => inject(AuthService).restaurarSesion())
  ]
};
