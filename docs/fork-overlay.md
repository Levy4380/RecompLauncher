# Overlay (menú rápido): funcionamiento y cuestiones

Notas del fork sobre el menú rápido que se abre durante una partida. Diseño actual:
[canvas "Overlay de RecompLauncher (estado actual)"](https://claude.ai/artifact/UyicF6iE3vaMB4616dtZq1).

## Cómo funciona hoy

- **Apertura**: un toque del botón central (Xbox / PS / Home) o Ctrl+F12 mientras corre un juego.
  - El botón actúa **al soltarlo**, no al apretarlo, y **solo si fue un toque**: menos de 500 ms y sin otro botón apretado en el medio (`GuideTap` en `src-tauri/src/pads.rs`; lo mismo en la lectura propia de la ventana, `guideAt` en `ui/tv.js`).
  - Una pulsación larga no abre nada: es del módulo de joystick (joystick-mode-detector), que abre su propio menú con Guide mantenido 0,6 s.
  - En Big Picture, el mismo toque abre y cierra la hoja de salida.
- **Ventana**: `overlay`, creada a demanda por `src-tauri/src/ingame.rs` (`present_overlay`).
  - Sin decoración y siempre encima.
  - En Linux se pone en `set_fullscreen(true)` después de `show()`, porque GNOME Wayland ignora posición y tamaño (antes quedaba en 800×600).
- **Fondo**: la ventana no es transparente en GNOME Wayland, así que no se ve el juego.
  - En su lugar se muestra el arte del juego: el hero, desenfocado sobre toda la ventana.
  - El arte viene de `overlay_art` (`lib.rs`), que usa `game_art`: primero las imágenes propias (Customize) y, si no hay, las del catálogo. Se cachea al lanzar el juego.
- **Panel**: logo del juego (o su nombre), tiempo jugado y reloj arriba; abajo una fila de botones: Reanudar y Cerrar juego.
- **Pantallas y TV**: RecompLauncher ya no las toca. Lo gestiona todo el módulo de joystick (su menú rápido llama a control-pantallas y control-tv). Se quitaron `fork_screens.rs`, `fork_tv.rs` y `ui/quick-items.js`.
- **Controles**: ◀ ▶ mueve el foco, A elige, B (o Menu / View) vuelve al juego. Clic en el arte reanuda el juego.
- **Código UI**: `ui/overlay.html`, `ui/overlay.css`, `ui/overlay.js`. Textos en `ui/i18n/es.json`.
- **Sobre el launcher (Big Picture)**: no se usa este overlay. La hoja de salida (B en Inicio, o un toque de Guide) es una franja inferior transparente con degradé negro (`exitSheet` en `ui/tv.js`, `.tv-exit` en `ui/tv.css`): Escritorio (Salir del modo Big Picture) y Salir.
  - Con el aspecto del overlay: sin título, botones cuadrados en una fila a la misma altura y la guía de botones debajo (◀ ▶ Mover, A Seleccionar, B Atrás), con los íconos del mando en uso (`exitHints`, `.tv-exit-hints`).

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

- [x] Acciones de `control-tv` y modos de pantalla en el menú (2026-12-20/21). **Quitado el 2026-12-21**: pasan al módulo de joystick.
- [x] Guide al soltar y solo con un toque, para no chocar con la pulsación larga del módulo de joystick (2026-12-21).
- [x] ¿El atajo F12 / View + RB para capturas sigue funcionando aunque no esté en el menú? Sí: `pads.rs` y `ingame.rs` lo siguen manejando.
- [ ] 

## Decisiones tomadas

- Se abandona la transparencia sobre el juego (fondo negro en GNOME Wayland/XWayland) y se usa el arte del juego en su lugar.
