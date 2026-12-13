# Commits, versiones y registro de cambios

Decisión del propietario (13/12/2026): los commits siguen **Conventional Commits 1.0.0** y las versiones **Semantic
Versioning 2.0.0** (SemVer), las dos convenciones más usadas. Cada versión publicada queda con su etiqueta de Git y su
entrada en [CHANGELOG.md](../CHANGELOG.md). Cómo se sube el número en el código: [despliegue.md](despliegue.md), sección 9.

## 1. Mensaje de commit

```
<tipo>(<alcance>): <descripción>

[cuerpo: por qué y qué cambia, opcional]

[pies: BREAKING CHANGE, Co-Authored-By…, opcionales]
```

- **Tipo**, en inglés como dice la convención y en minúsculas (tabla de abajo).
- **Alcance**, opcional: la parte de Janery que cambia, en minúsculas y sin espacios. Por ejemplo `cartera`, `creditos`,
  `ahorros`, `socios`, `caja`, `diario`, `ventanilla`, `whatsapp`, `auth`, `parametros`, `db`, `navidad`, `deploy`.
- **Descripción**, en español: qué cambia para quien usa la aplicación, empezando en minúscula y sin punto final. La
  primera línea entera cabe en 100 caracteres.
- **Cuerpo**: una línea en blanco después del título. Explica el porqué y las decisiones del propietario con su fecha.
- Un commit hace una sola cosa. Si el título necesita «y», probablemente son dos commits.

| Tipo | Para qué | Versión que sube al publicar |
|---|---|---|
| `feat` | Algo nuevo para las personas: pantalla, función, dato visible o regla de negocio | MENOR |
| `fix` | Corrige algo que funcionaba mal | PARCHE |
| `perf` | Más rápido, sin cambiar lo que hace | PARCHE |
| `refactor` | Reordena el código sin cambiar lo que hace | PARCHE |
| `style` | Solo apariencia que no cambia lo que se puede hacer (colores, espacios, adornos) | PARCHE |
| `test` | Pruebas | PARCHE |
| `docs` | Solo documentación | PARCHE |
| `build` | Dependencias, Maven, npm, Docker | PARCHE |
| `ci` | GitHub Actions y tareas automáticas | PARCHE |
| `chore` | Mantenimiento que no entra en las anteriores, como subir la versión | — |
| `revert` | Deshace un commit anterior; el cuerpo dice cuál | según lo que deshace |

**Cambio que rompe** (MAYOR): un `!` después del tipo o alcance (`feat(api)!: …`) y un pie `BREAKING CHANGE: <qué
rompe>`. En Janery la MAYOR solo la sube el propietario (sección 2), así que un cambio que rompe se avisa y se le
consulta antes de publicarlo.

Ejemplos:

```
feat(cartera): fecha de entrega y vencimiento de los emergentes
fix(diario): los aportes de un cobro cuentan como ingreso
perf(creditos): una sola consulta para las cuotas de todos los créditos
style(navidad): gorrito un poco más inclinado a la derecha
docs: convención de commits y versiones
chore(release): 0.18.0
```

Los commits anteriores al 13/12/2026 no siguen la convención y no se reescriben.

### Comprobación automática

El hook [.githooks/commit-msg](../.githooks/commit-msg) rechaza un mensaje que no siga el formato. Se activa una vez en
cada clon:

```powershell
git config core.hooksPath .githooks
```

Los commits que crea Git (`Merge …`, `Revert …`) pasan sin cambios. No saltarse el hook con `--no-verify`: si rechaza el
mensaje, se corrige el mensaje.

## 2. Número de versión

`MAYOR.MENOR.PARCHE`, como dice SemVer. Lo que sube lo decide el commit más importante que entra a `main` desde la
versión anterior:

- algún `feat` → **MENOR** y PARCHE vuelve a 0 (0.17.0 → 0.18.0);
- solo `fix`, `perf`, `refactor`, `style`, `test`, `docs`, `build` o `ci` → **PARCHE** (0.17.0 → 0.17.1);
- `!` o `BREAKING CHANGE` → mientras sea 0.x sube la MENOR; la **MAYOR** (1.0.0) es la etapa estable y solo la decide
  el propietario.

Una sola subida por publicación, aunque lleve muchos commits. Los push a otras ramas no la cambian. Nunca se repite ni se
baja un número.

## 3. Publicar una versión

Al llevar una rama a `main` (pasos completos en [despliegue.md](despliegue.md), sección 9):

1. Revisar los commits nuevos (`git log --oneline v<anterior>..HEAD`) y decidir el número con la sección 2.
2. Pasar la sección «Sin publicar» de [CHANGELOG.md](../CHANGELOG.md) a `## [X.Y.Z] - AAAA-MM-DD`, agrupada en
   «Nuevo», «Corregido» y «Cambiado».
3. Subir la versión en `backend/pom.xml` y en el frontend.
4. Commit `chore(release): X.Y.Z` con esos archivos.
5. Etiqueta anotada en ese commit y subirla junto con `main`:

   ```powershell
   git tag -a vX.Y.Z -m "X.Y.Z"
   git push origin main vX.Y.Z
   ```

Las versiones publicadas antes del 13/12/2026 se etiquetaron ese día en el commit donde cambió el número:
v0.2.0, v0.15.1, v0.15.2, v0.15.3, v0.16.0, v0.16.1 y v0.17.0.
