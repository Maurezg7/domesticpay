# 10 — Dirección de diseño (UI/UX)

> Fuente de verdad visual para la web. Todas las tareas de `web/` la siguen.
> Objetivo: una interfaz **hermosa, cálida y confiable**, con **profundidad 3D donde aporta significado**, y **liviana**.

## v2 — Escena insignia "Cada pago es un ladrillo" (16/12/2026, reemplaza la prohibición de WebGL **solo en la landing**)

Los sitios campeones (Igloo Inc, Site of the Year 2024 de Awwwards; Lusion v3, SOTY 2023) no usan cards con tilt:
construyen **un único mundo 3D en tiempo real que es la metáfora de la marca**, y el scroll narra dentro de ese mundo.
Las cards CSS se quedan para el resto de la web; la landing tiene una escena insignia.

**Historia (scroll de 4 actos, en una sola escena WebGL fija detrás del contenido):**
1. **Llega el sueldo** — una gota de luz coral cae sobre fondo `bone`, con partículas suaves.
2. **Se divide** — al tocar el techo del logo (los mismos trazos de `brand/mark.svg`, como tubos 3D con terminaciones redondas) la luz se separa en 3 corrientes:
   repago (vuelve al empleador, `ink`), fondo de emergencia (llena un frasco de vidrio, `coral`) y neto (llega a la trabajadora, `bone` luminoso).
   Los montos que aparecen junto a cada corriente son los del pago real que lee `app/page.tsx` (nunca inventados).
3. **El historial se construye** — cada pago real del historial es un bloque que se apila; los bloques arman la casa del logo en 3D.
4. **El pasaporte** — la casa terminada se aplana y gira hasta convertirse en la credencial con el score real; la transición entrega al pasaporte HTML.

**Reglas técnicas:**
- `three` (sin react-three-fiber), con imports puntuales para tree-shaking. Geometría **procedural** (tubos con los paths del logo, cajas redondeadas, un cilindro para el frasco): cero modelos que descargar. Material del frasco: `MeshPhysicalMaterial` con `transmission`.
- Carga **diferida** con `next/dynamic` (`ssr: false`) y solo después del primer pintado (`requestIdleCallback`). El LCP sigue siendo el titular HTML.
- Presupuesto: chunk de la escena **≤ 180 KB gzip**; el resto de las rutas no lo descarga. 60 fps en una laptop integrada; `devicePixelRatio` tope 1.75.
- El scroll mueve una línea de tiempo (0 → 1) con `requestAnimationFrame` y lerp. **Sin scroll-jacking**: el scroll es nativo.
- **Fallback** (`prefers-reduced-motion`, sin WebGL, `navigator.hardwareConcurrency <= 4` o `saveData`): imagen estática `public/brand/mark-3d-960.webp` (render de Blender). El contenido HTML es idéntico en los dos casos.
- La escena pausa cuando sale del viewport o la pestaña está oculta.
- Texto siempre en HTML (accesible y traducible) por encima del canvas; nada de texto importante dentro de WebGL.

**Implementado (16/12/2026)** en `web/components/hero-scene/` (`scene.ts` geometría y materiales, `timeline.ts` línea de tiempo pura, `HeroScene.tsx` bucle y scroll):
- Cada sección de la landing lleva `data-scene-act="1..4"` y mueve su propio tramo de la línea de tiempo, así el 3D queda sincronizado con el texto sea cual sea el alto de las secciones.
- Escenario fijo en la columna derecha (`[data-scene-stage]`, solo `lg`). Estados `off → loading → on` o `fallback`, controlados por CSS. En el acto 4 la variable `--dp-handoff` desvanece el canvas y muestra la credencial HTML con el score real.
- Los montos del pago real se anclan a cada corriente proyectando puntos 3D a la pantalla (HTML, no texto en WebGL). El puntero orbita la cámara apenas (parallax).
- Medido: chunk de la escena 146.5 KB gzip, no se precarga en el HTML inicial; debajo de `lg` no se descarga.

**Blender** (`~/.local/opt/blender-4.5.17-linux-x64/blender`, script de referencia `brand/render_mark.py`): para el póster de fallback, la imagen OG y los estados vacíos, renderizados con la misma luz y paleta que la escena.

## Tipografía cinética y anime.js (16/12/2026, pedido del humano)

- **CSS primero** (`web/components/kinetic-text.tsx` + `globals.css`): titular del hero que sube palabra por palabra (`rise`),
  títulos de actos que pasan de finos y tenues a peso completo con el scroll (`scrub`, scroll-driven animations; cada palabra
  reserva el ancho de su peso final para que las líneas no se reacomoden), "Cada pago es un ladrillo." con letras que caen
  como ladrillos (`drop`), banda final de texto gigante que se desliza con el scroll (`KineticMarquee`), etiquetas de botón
  que ruedan al pasar el puntero (`RollLabel`) y score que cuenta desde 0 (`CountUp`, `@property`).
- **anime.js 5** (`web/components/anime.tsx`), cargado bajo demanda y solo en el navegador, donde CSS no alcanza:
  montos USDC con decimales que cuentan (`AnimatedAmount`), entradas escalonadas y barras con resorte (`AnimeReveal`) y la
  celebración cuando crece el fondo de emergencia (`FundTile`: una gota coral cae y la tarjeta late). El último cuadro
  siempre muestra el valor exacto del contrato.
- Todo el texto sigue siendo HTML. Con `prefers-reduced-motion` o sin soporte de scroll timelines, se ve estático.

## Principios

1. **Dignidad antes que "cripto".** Nada de neones, gradientes arcoíris ni jerga. Se tiene que sentir como una app bancaria premium, pero cálida.
2. **El 3D cuenta algo.** Cada efecto 3D representa algo del producto (el pasaporte es una credencial física, el sueldo se divide en capas). Nunca decoración gratuita.
3. **Liviano.** 3D con **CSS** (`perspective`, `transform-style: preserve-3d`, `rotateX/Y`, `translateZ`) y un poco de JS para seguir el puntero.
   **Prohibido fuera de la escena insignia de la landing (ver v2)**: Three.js, react-three-fiber, Spline, Lottie y librerías de animación pesadas. Para orquestar animaciones se usa **anime.js** (decisión del humano, ver "Tipografía cinética y anime.js"), con imports puntuales y carga diferida.
   Meta: First Load JS de cada ruta < 150 KB; Lighthouse Performance ≥ 90 en mobile.
4. **Mobile-first en `/worker`.** En celular, el 3D se reduce a efectos al tocar y al scrollear (sin tilt por puntero) y nunca bloquea una acción.
5. **Accesible.** Contraste AA, foco visible, botones ≥ 44 px, `aria-live` en confirmaciones.
   **`prefers-reduced-motion: reduce` desactiva todo tilt, parallax y rotación** (queda solo un fade).

## Marca

| Token | Valor | Uso |
|---|---|---|
| `ink` | `#0B1626` | Navy profundo (confianza): texto principal, fondos oscuros, cards premium |
| `coral` | `#F0603F` | **Solo acción**: CTA principal y la gota del sueldo. Texto navy encima (5.6:1) |
| `coral-ink` | `#B8432A` | Coral como texto sobre fondos claros (5.1:1) |
| `success` | `#12A36B` | **Verde dinero**: fondo de emergencia, ahorro, montos que crecen, "a tiempo" |
| `success-ink` | `#0D7049` | Verde como texto (5:1 incluso sobre su tinte) |
| `bone` | `#FAF7F2` | Fondo general (calidez) |
| `ink-soft` | `#1B2A40` | Superficies sobre `ink` |
| `mist` | `#E9E4DA` | Bordes, divisores |
| `warning` | `#C98A1B` | "Tarde" |

Psicología del color (decisión del humano, 17 dic 2026): navy = confianza y estabilidad; verde = dinero, ahorro y
crecimiento; coral = cercanía y acción. Cada color tiene un solo significado: el coral ya no marca el ahorro
(antes marcaba a la vez el fondo de emergencia y los botones). En la escena 3D el chorro y el frasco del fondo
son verdes y el neto continúa el coral de la gota. El trazo coral del logo (`#E8715A`) no cambia.

- Logo: `web/public/brand/mark.svg` (fondo claro), `mark-light.svg` (fondo oscuro). Íconos de app ya en `web/app/`.
- Tipografía: **una sola familia** con `next/font` (recomendado: `Inter` o `Geist`), `font-feature-settings: "tnum"` en montos.
  Títulos grandes con tracking ajustado (`-0.02em`), cuerpo 16 px mínimo.
- Radios generosos (`rounded-2xl`/`rounded-3xl`), sombras suaves en capas (no una sola sombra dura), mucho aire.
- Montos: el número grande y el "USDC" chico y más tenue. Siempre 2 decimales.

## Dónde va el 3D (y dónde no)

| Lugar | Efecto | Por qué |
|---|---|---|
| **Pasaporte `/passport/[address]`** | **Credencial 3D**: card con tilt que sigue al puntero (máx. ±10°), brillo holográfico sutil que se mueve con el ángulo (gradiente cónico con `mix-blend-mode`), score en `translateZ` por delante. Al cargar, la card "gira" de canto a frente una vez. | Es la pieza estrella del pitch: un pasaporte crediticio que se siente como una credencial real. |
| **Landing, "Cómo funciona"** | **Split en capas 3D**: una card "Sueldo 100 USDC" que al scrollear se separa en 3 capas apiladas en Z (repago, fondo de emergencia en coral, neto), en vista isométrica suave. | Muestra en un segundo lo que hace `deposit_salary` en una sola transacción. |
| **Landing, hero** | Mockup del celular de la trabajadora y la credencial flotando en perspectiva con parallax leve al mover el puntero. | Primera impresión premium sin video ni WebGL. |
| **`/worker` inicio** | La card del score y el fondo de emergencia con profundidad al tocar (press → `translateZ` hacia atrás + sombra). Contador animado del score. | Feedback táctil en mobile. |
| **`/employer` vista previa del split** | Las 3 cifras de la simulación aparecen como capas que se separan (misma pieza que la landing, versión compacta). | Coherencia: el empleador ve lo mismo que se explicó en la landing. |
| Formularios, tablas, historial, botones | **Sin 3D.** Solo microinteracciones (hover, foco, skeletons). | Claridad y velocidad. |

## UX

- **Un objetivo por pantalla** y un solo CTA coral por vista.
- Estados de cada transacción: `preparando → firma en tu billetera → enviando → confirmado ✓ (link a stellar.expert)` o error traducido de `web/lib/errors.ts`. Nunca un spinner mudo.
- **Skeletons** con la forma del contenido real mientras se lee el contrato, nunca pantallas en blanco.
- Lenguaje: tuteo, frases cortas. "Fondo de emergencia", "código para cobrar", "adelanto sin intereses". Nunca "vault", "address", "tx", "stroops".
- Vacíos con intención: si no hay pagos, una ilustración simple con el `mark` y el siguiente paso ("Pídele a tu empleador tu primer pago con tu código para cobrar").
- Confirmaciones con celebración sobria: el monto cuenta hacia arriba y la capa coral "cae" al fondo de emergencia.

## Referencias (investigadas el 16/12/2026) y qué tomamos

| Referencia | Qué hace | Qué adoptamos |
|---|---|---|
| Marqeta (roundup fintech 2026 de Webstacks) | La tarjeta acompaña al usuario mientras baja por la home | En la landing, **la credencial del pasaporte acompaña el scroll** y cambia de ángulo en cada sección (hero → "cómo funciona" → pasaporte), con `position: sticky` + CSS vars, sin WebGL |
| Tot, "3D Credit Card Hero" (Awwwards) | Tarjeta 3D como protagonista del hero | El hero es la **credencial 3D**, no una ilustración genérica |
| Digidop, membership card (Awwwards) | Tilt 3D al pasar el mouse sobre una credencial | `tilt-card.tsx` con brillo holográfico sutil |
| Tendencias 2026 (Figma, Webflow, IONOS, Hostinger) | Tipografía grande y expresiva, micro-interacciones, scroll narrativo, design tokens, performance | Títulos display enormes (clamp 48–96 px) con tracking negativo; **la landing cuenta una historia** en 3 actos (el problema → el sueldo se divide → el pasaporte); colores y radios como tokens de Tailwind; presupuesto de peso estricto |
| Atlas Card (Goodface) | Producto en 3D con modo oscuro por defecto | Secciones alternas: `bone` (claras) y `ink` (oscuras premium) para la sección del pasaporte |

Lo que **no** tomamos: renders 3D pesados, WebGL, video de fondo, cursores personalizados, scroll-jacking (rompe accesibilidad y mobile).

## Implementación sugerida

- `web/components/tilt-card.tsx`: componente cliente que setea `--rx/--ry` (CSS vars) desde `pointermove` con `requestAnimationFrame`, resetea en `pointerleave`, y no hace nada con `prefers-reduced-motion` o `pointer: coarse`.
- `web/components/split-layers.tsx`: las 3 capas con `transform-style: preserve-3d`; la separación la maneja una CSS var controlada por `IntersectionObserver` o por la vista previa.
- Las animaciones solo con `transform` y `opacity` (nada que provoque layout). `will-change` solo durante la interacción.
