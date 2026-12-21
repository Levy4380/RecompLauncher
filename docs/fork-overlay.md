# Overlay (menú rápido): funcionamiento y cuestiones

Notas del fork sobre el menú rápido que se abre durante una partida. Diseño actual:
[canvas "Overlay de RecompLauncher (estado actual)"](https://claude.ai/artifact/UyicF6iE3vaMB4616dtZq1).

## Cómo funciona hoy

- **Apertura**: mantener View/Select (Create en PlayStation) o Ctrl+F12 mientras corre un juego.
- **Ventana**: `overlay`, creada a demanda por `src-tauri/src/ingame.rs` (`present_overlay`).
  - Sin decoración y siempre encima.
  - En Linux se pone en `set_fullscreen(true)` después de `show()`, porque GNOME Wayland ignora posición y tamaño (antes quedaba en 800×600).
- **Fondo**: la ventana no es transparente en GNOME Wayland, así que no se ve el juego.
  - En su lugar se muestra el arte del juego: el hero, en modo cover sobre toda la ventana, con degradé hacia la izquierda.
  - El logo va arriba a la derecha.
  - El arte viene de `overlay_art` (`lib.rs`), que usa `game_art`: primero las imágenes propias (Customize) y, si no hay, las del catálogo. Se envía como data URL y se cachea el último juego.
- **Panel**: 600px a la izquierda, con marca y reloj, nombre del juego y tiempo jugado, más estas acciones:
  - Reanudar.
  - Modo de pantalla.
  - Hacer una captura.
  - Capturas y biblioteca.
  - Cerrar juego.
- **Modo de pantalla** (`fork_screens.rs`): lee `control-pantallas state --json` (grupo actual, sus modos y todos los grupos, cada uno con `id` y `name`) y cambia con `mode set ID`. Se compara y se manda el id; se muestra el nombre.
  - Lista los modos del grupo actual y marca con un punto el actual y con un tag el predeterminado.
  - B vuelve al menú principal.
- **Controles**:
  - Arriba/abajo mueve el foco: botón blanco con halo cian.
  - A elige.
  - B vuelve al juego (o al menú, si está en una sublista).
  - Clic en el arte reanuda el juego.
- **Código UI**: `ui/overlay.html`, `ui/overlay.css`, `ui/overlay.js`. Textos en `ui/i18n/es.json`.
- **Sobre el launcher (Big Picture)**: no se usa este overlay. La hoja de salida (B en Inicio, o Guide) es una franja inferior transparente con degradé negro (`exitSheet` en `ui/tv.js`, `.tv-exit` en `ui/tv.css`): Modo de pantalla (Linux; abre los modos del grupo en la misma franja), Salir del modo Big Picture y Salir de RecompLauncher.

## Rediseño pedido (2026-12-20)

Propuesta en el mismo canvas, fila "Propuesta".

- [x] **Arte precargado**: al lanzar el juego se cachean el hero y el logo, así el overlay los muestra al instante. Hoy `overlay_art` los busca recién al abrir el menú, y solo guarda el último juego.
- [x] **Fondo con blur**: el hero se muestra desenfocado (blur ~14px, escalado 1.08 para que no se vean los bordes). Así alcanza con bajar y cachear una versión de menor resolución, que pesa menos y se carga antes. El logo sigue en buena resolución.
- [x] **Logo del juego** arriba a la izquierda, en lugar del logo de RecompLauncher.
- [x] **Sin sidebar**: una fila horizontal de botones cuadrados. Se navega con ◀ ▶.
- [x] **Modo de pantalla precargado**: al abrir el overlay ya se consultan el modo actual y los modos del grupo (`screens_state`), para que navegar no tenga demora.
- [x] **Nombres**: modos y grupos se muestran con el nombre que les da control-pantallas (`name`); sin nombre, la herramienta ya da el id en palabras (`couch_debugging` → "Couch Debugging").
- [x] **Elegir Modo de pantalla**:
  - La fila principal (Reanudar, Modo de pantalla, Cerrar) se desliza hacia arriba y debajo aparecen los modos del grupo.
  - ▲ cierra la fila de modos.
  - Los modos van sin icono, porque no hay forma de identificarlos.
- [x] **Apertura con el botón central** (Xbox / PS / Home) en lugar de mantener View/Select. Ctrl+F12 sigue igual. Hay que cambiar también el texto de ayuda del overlay.
- [x] **Se quitan** "Hacer una captura" y "Capturas y biblioteca".

## Cuestiones abiertas

- [ ] Acciones de `control-tv` en el menú (cuáles: entrada HDMI, volumen, apagar…).
- [x] ¿El atajo F12 / View + RB para capturas sigue funcionando aunque no esté en el menú? Sí: `pads.rs` y `ingame.rs` lo siguen manejando.
- [ ] 

## Decisiones tomadas

- Se abandona la transparencia sobre el juego (fondo negro en GNOME Wayland/XWayland) y se usa el arte del juego en su lugar.
