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
- **Panel**: logo del juego (o su nombre), tiempo jugado y reloj arriba; abajo una fila de botones: Reanudar, los items compartidos (Modo de pantalla, TV) y Cerrar juego.
- **Lista unificada** (`ui/quick-items.js`, lo cargan `overlay.html` e `index.html`): una sola definición de los items que comparten el overlay y la hoja de salida de Big Picture.
  - Cada item: `id`, etiqueta (inglés, pasa por `t()`), icono, en qué sistema va (`here`), cómo leer su estado (`read`), si se muestra con ese estado (`shown`), su sublista (`options`), qué hace al elegir una opción (`pick`) y los textos mientras y después.
  - Cada menú los dibuja a su manera y agrega los suyos: el overlay pone Reanudar antes y Cerrar juego después (fila con ◀ ▶, sublista abajo que se cierra con ▲); la salida pone Salir del modo Big Picture y Salir de RecompLauncher después (franja inferior, la sublista en la misma franja, B vuelve).
  - Los estados se leen cada vez que se abre el menú, así la sublista aparece al instante. Un item que aparece o desaparece con su estado (la TV) redibuja la fila o la franja en el lugar.
- **Modo de pantalla** (`fork_screens.rs`): lee `control-pantallas state --json` (grupo actual, sus modos y todos los grupos, cada uno con `id` y `name`) y cambia con `mode set ID`. Se compara y se manda el id; se muestra el nombre.
  - Lista los modos del grupo actual y marca con un punto el actual y con un tag el predeterminado.
  - B vuelve al menú principal.
- **Controles**:
  - Arriba/abajo mueve el foco: botón blanco con halo cian.
  - A elige.
  - B vuelve al juego (o al menú, si está en una sublista).
  - Clic en el arte reanuda el juego.
- **Código UI**: `ui/overlay.html`, `ui/overlay.css`, `ui/overlay.js`. Textos en `ui/i18n/es.json`.
- **TV** (`fork_tv.rs`): lee `control-tv state --json` (no habla con la TV, ~40 ms) y corre `control-tv action run ID`, solo con un id que la herramienta listó.
  - La sublista empieza con Subir volumen, Bajar volumen, Apagar e Inicio (acciones `volumen-mas`, `volumen-menos`, `apagar`, `inicio`, con textos e iconos del launcher) si existen; después el resto de las acciones, por su `name`.
  - Sin TV configurada o sin acciones, el item no aparece.
  - Las acciones van en fila (una tras otra, en el orden apretado) y el menú no las espera: el volumen se puede apretar varias veces seguidas. Ninguna cierra el menú, tampoco Apagar.
- **Sobre el launcher (Big Picture)**: no se usa este overlay. La hoja de salida (B en Inicio, o Guide) es una franja inferior transparente con degradé negro (`exitSheet` en `ui/tv.js`, `.tv-exit` en `ui/tv.css`): los items compartidos (Modo de pantalla y TV, Linux), Salir del modo Big Picture y Salir de RecompLauncher.
  - Con el mismo aspecto que el overlay: botones cuadrados en una fila, blanco el enfocado; con una lista abierta, la fila queda arriba, más chica y atenuada, con el item abierto marcado, y la lista debajo en una sola fila que se desplaza de costado (`exitRow`, `.tv-exit-row`). La sombra sube más con la lista abierta para que se lea sobre cualquier página.
  - En el overlay la lista también se desplaza de costado cuando no entra (`follow()` en `overlay.js`).
  - En los dos, los bordes de una fila que no entra se desvanecen del lado donde hay más botones, y una etiqueta larga se corta en dos líneas con «…».
  - Las salidas de la franja usan palabras cortas: Escritorio y Salir (el título de la franja ya dice qué se deja).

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

- [x] Acciones de `control-tv` en el menú: item TV en el overlay y en la salida de Big Picture, con volumen, apagar e inicio primero y el resto de las acciones después.
- [x] Una sola lista de opciones para el overlay y la salida de Big Picture (`ui/quick-items.js`).
- [x] ¿El atajo F12 / View + RB para capturas sigue funcionando aunque no esté en el menú? Sí: `pads.rs` y `ingame.rs` lo siguen manejando.
- [ ] 

## Decisiones tomadas

- Se abandona la transparencia sobre el juego (fondo negro en GNOME Wayland/XWayland) y se usa el arte del juego en su lugar.
