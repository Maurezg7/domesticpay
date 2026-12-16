# 10 — Dirección de diseño (UI/UX)

> Fuente de verdad visual para la web. Todas las tareas de `web/` la siguen.
> Objetivo: una interfaz **hermosa, cálida y confiable**, con **profundidad 3D donde aporta significado**, y **liviana**.

## Principios

1. **Dignidad antes que "cripto".** Nada de neones, gradientes arcoíris ni jerga. Se tiene que sentir como una app bancaria premium, pero cálida.
2. **El 3D cuenta algo.** Cada efecto 3D representa algo del producto (el pasaporte es una credencial física, el sueldo se divide en capas). Nunca decoración gratuita.
3. **Liviano.** 3D con **CSS** (`perspective`, `transform-style: preserve-3d`, `rotateX/Y`, `translateZ`) y un poco de JS para seguir el puntero.
   **Prohibido**: Three.js, react-three-fiber, Spline, Lottie y librerías de animación pesadas. Si hace falta orquestar animaciones, `motion` (ex Framer Motion) solo con `LazyMotion` + `domAnimation`.
   Meta: First Load JS de cada ruta < 150 KB; Lighthouse Performance ≥ 90 en mobile.
4. **Mobile-first en `/worker`.** En celular, el 3D se reduce a efectos al tocar y al scrollear (sin tilt por puntero) y nunca bloquea una acción.
5. **Accesible.** Contraste AA, foco visible, botones ≥ 44 px, `aria-live` en confirmaciones.
   **`prefers-reduced-motion: reduce` desactiva todo tilt, parallax y rotación** (queda solo un fade).

## Marca

| Token | Valor | Uso |
|---|---|---|
| `ink` | `#0F1B2D` | Texto principal, fondos oscuros, cards premium |
| `coral` | `#E8715A` | Acento único: CTA principal, "fondo de emergencia", lo que crece |
| `bone` | `#FAF7F2` | Fondo general |
| `ink-soft` | `#1B2A40` | Superficies sobre `ink` |
| `mist` | `#E9E4DA` | Bordes, divisores |
| `success` | `#2F9E6B` | "A tiempo", confirmaciones |
| `warning` | `#C98A1B` | "Tarde" |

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
- Estados de cada transacción: `preparando → firmá en tu wallet → enviando → confirmado ✓ (link a stellar.expert)` o error traducido de `web/lib/errors.ts`. Nunca un spinner mudo.
- **Skeletons** con la forma del contenido real mientras se lee el contrato, nunca pantallas en blanco.
- Lenguaje: tuteo, frases cortas. "Fondo de emergencia", "código para cobrar", "adelanto sin intereses". Nunca "vault", "address", "tx", "stroops".
- Vacíos con intención: si no hay pagos, una ilustración simple con el `mark` y el siguiente paso ("Pedile a tu empleador tu primer pago con tu código para cobrar").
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
