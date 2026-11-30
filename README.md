# Ritmos Cafelito LAB

Web estática (GitHub Pages) que enseña a cada corredor sus zonas y ritmos a partir de su test de 2 km, el entreno de la semana en versión Normal o Sencillo, y su evolución entre tests.

## Cómo protege los datos

- El repositorio es público, pero **no contiene nombres, tiempos ni entrenos en claro**. Solo hay archivos cifrados.
- Cada corredor tiene un código de 12 caracteres (`xxxx-xxxx-xxxx`). Su archivo se llama como el hash del código y se cifra con AES-GCM, con la clave derivada del código (PBKDF2-SHA256, 250 000 iteraciones). El descifrado ocurre en el navegador del corredor.
- Los datos reales de origen (corredores, códigos, tests y entrenos) están en `private/source.enc.json`, cifrados con la clave del administrador (`ADMIN_PASS`). Sin esa clave no se pueden leer ni cambiar.
- El código viaja en la parte `#` del enlace, que el navegador no envía al servidor. El móvil lo recuerda; si se borra, basta abrir otra vez el enlace.

Guarda `ADMIN_PASS` en un gestor de contraseñas. Si se pierde, hay que volver a crear los datos. Si un código se filtra, `new-code` lo invalida, aunque el archivo antiguo seguirá en el historial de git y abriría los datos de esa fecha.

## Uso semanal (administrador)

Necesita Node 20 o superior. Todos los comandos llevan la clave: `ADMIN_PASS=... node tools/cli.js <comando>`.

| Comando | Para qué |
|---|---|
| `init` | Crea los datos cifrados vacíos (solo la primera vez) |
| `set-base https://usuario.github.io/caflab/` | Dirección de la web, para los enlaces |
| `add-runner "Nombre Apellido"` | Alta de un corredor; imprime su código y enlace |
| `import-tests tests.csv` | Importa tests desde un CSV `nombre;fecha;tiempo` (fecha `AAAA-MM-DD`, tiempo `8:44` o `524`) |
| `add-test "Nombre" 2026-11-17 8:44` | Añade o corrige un test |
| `add-workouts entrenos.json` | Añade o actualiza entrenos (ver formato) |
| `remove-workout AAAA-MM-DD ["título"]` | Elimina entrenos de una fecha |
| `demo "Nombre" carpeta` | Copia de la web con el código de ese corredor ya puesto, para enseñarla sin enlace |
| `new-code "Nombre"` | Nuevo código para quien perdió el suyo |
| `remove-runner "Nombre"` | Baja de un corredor |
| `links` | Escribe `.work/enlaces.csv` con los enlaces (no se sube a GitHub) |
| `export` | Muestra todos los datos descifrados |
| `build` | Regenera los archivos de `data/` |

Después de cualquier cambio, sube `data/` y `private/` con git. GitHub Pages publica solo.

### Formato de un entreno

```json
{
  "date": "2026-12-01",
  "title": "Martes 1 · Activación",
  "note": "Texto opcional bajo el entreno",
  "levels": {
    "normal":   [{ "reps": 3, "parts": [[240, "Fuerte"], [90, "Suave trote"]] }],
    "sencillo": [{ "reps": 3, "parts": [[180, "Fuerte"], [90, "Suave trote"]] }]
  }
}
```

Cada `parts` es `[segundos, esfuerzo]` o un grupo anidado `{ "reps": 2, "parts": [...] }`. Un bloque puede llevar `"rec": [segundos, esfuerzo]` para la recuperación entre bloques. Los esfuerzos válidos son `Fuerte`, `Controlado`, `Suave trote` y `Recuperación`. Su equivalencia en % del test está en `assets/pace.js` (`EFFORT`) y es provisional hasta que la confirme el entrenador.

## Ritmos

Misma fórmula que el Excel del entrenador: velocidad del test = 7200 / segundos; ritmo al X % = segundos / 2 / (X / 100). Zonas: Z1 60–70, Z2 70–80, Z3 80–87, Z4 87–95, Z5 95–105, Z6 más de 105 %.

## Pruebas

```
npm test
```

## Publicar

En GitHub: Settings → Pages → Deploy from a branch → `main` / raíz.
