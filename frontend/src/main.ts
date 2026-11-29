import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { evitarCambiosConRueda } from './app/shared/utils/rueda';

// Antes de arrancar Angular, para que mover la rueda no le haga revisar la pantalla.
evitarCambiosConRueda(document);

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
