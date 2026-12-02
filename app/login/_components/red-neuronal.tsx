"use client";

import { useEffect, useRef, type RefObject } from "react";

// Red de puntos unidos que cubre el fondo del login. Los puntos derivan despacio; los cercanos se unen con una línea
// que se desvanece con la distancia. El mouse actúa como un nodo más: se conecta con los puntos de su alrededor y los
// atrae suavemente. Colores del isotipo (azul #0637C2 y celeste #12B5F5), en baja opacidad para no competir con el texto.
//
// `zona` (la tarjeta del formulario) es una zona protegida: ningún punto la cruza. Al cargar, los puntos que caen
// dentro salen empujados hacia afuera (la zona "se despeja"), y los que pasan cerca se anclan a su borde con un hilo
// celeste. Mientras el formulario envía (data-estado="enviando" en el contenedor), los anclajes se intensifican.
//
// Rendimiento: un canvas, un solo rAF, pausa con la pestaña oculta. Con movimiento reducido se dibuja una vez, quieta.

type Punto = { x: number; y: number; vx: number; vy: number; r: number; celeste: boolean };
type Rect = { l: number; t: number; r: number; b: number };

const DISTANCIA_ENLACE = 120; // px: hasta dónde se unen dos puntos
const RADIO_MOUSE = 180; // px: alcance del mouse
const DENSIDAD = 7000; // px² por punto
const MAX_PUNTOS = 200;
const MARGEN_ZONA = 14; // px: separación mínima entre los puntos y la tarjeta
const ALCANCE_ANCLA = 105; // px: hasta dónde un punto se ancla al borde de la tarjeta

export function RedNeuronal({ zona }: { zona?: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const panel = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !panel || !ctx) return;

    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ancho = 0;
    let alto = 0;
    let puntos: Punto[] = [];
    const mouse = { x: 0, y: 0, activo: false };
    let frame = 0;
    let intensidad = 0; // 0 en reposo, sube a 1 mientras se envía el formulario

    function crearPuntos() {
      const n = Math.min(MAX_PUNTOS, Math.round((ancho * alto) / DENSIDAD));
      puntos = Array.from({ length: n }, () => ({
        x: Math.random() * ancho,
        y: Math.random() * alto,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        r: 1.2 + Math.random() * 1.6,
        celeste: Math.random() < 0.35,
      }));
    }

    function medir() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = panel!.getBoundingClientRect();
      ancho = r.width;
      alto = r.height;
      canvas!.width = Math.round(ancho * dpr);
      canvas!.height = Math.round(alto * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      crearPuntos();
    }

    // Rectángulo de la zona protegida en coordenadas del canvas, ya con el margen.
    function rectZona(): Rect | null {
      const el = zona?.current;
      if (!el) return null;
      const p = panel!.getBoundingClientRect();
      const z = el.getBoundingClientRect();
      return { l: z.left - p.left - MARGEN_ZONA, t: z.top - p.top - MARGEN_ZONA, r: z.right - p.left + MARGEN_ZONA, b: z.bottom - p.top + MARGEN_ZONA };
    }

    function dibujar(z: Rect | null) {
      ctx!.clearRect(0, 0, ancho, alto);

      // Enlaces entre puntos cercanos.
      for (let i = 0; i < puntos.length; i++) {
        const a = puntos[i];
        for (let j = i + 1; j < puntos.length; j++) {
          const b = puntos[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > DISTANCIA_ENLACE * DISTANCIA_ENLACE) continue;
          const t = 1 - Math.sqrt(d2) / DISTANCIA_ENLACE;
          ctx!.strokeStyle = `rgba(26, 85, 128, ${(t * 0.2).toFixed(3)})`;
          ctx!.lineWidth = 1;
          ctx!.beginPath();
          ctx!.moveTo(a.x, a.y);
          ctx!.lineTo(b.x, b.y);
          ctx!.stroke();
        }
      }

      // Anclajes al borde de la zona protegida: cada punto cercano tira un hilo al punto más próximo del borde.
      if (z) {
        const alfaBase = 0.42 + intensidad * 0.45;
        for (const p of puntos) {
          const cx = Math.min(Math.max(p.x, z.l), z.r);
          const cy = Math.min(Math.max(p.y, z.t), z.b);
          const d = Math.hypot(p.x - cx, p.y - cy);
          if (d > ALCANCE_ANCLA || d === 0) continue;
          const t = 1 - d / ALCANCE_ANCLA;
          ctx!.strokeStyle = `rgba(18, 160, 230, ${(t * alfaBase).toFixed(3)})`;
          ctx!.lineWidth = 1.1 + intensidad * 0.5;
          ctx!.beginPath();
          ctx!.moveTo(p.x, p.y);
          ctx!.lineTo(cx, cy);
          ctx!.stroke();
          // Nodo de anclaje sobre el borde.
          ctx!.fillStyle = `rgba(18, 181, 245, ${(t * (0.55 + intensidad * 0.4)).toFixed(3)})`;
          ctx!.beginPath();
          ctx!.arc(cx, cy, 1.8 + intensidad, 0, Math.PI * 2);
          ctx!.fill();
        }
      }

      // Enlaces del mouse: más intensos y en celeste, como si el cursor fuera una neurona activa.
      if (mouse.activo) {
        for (const p of puntos) {
          const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
          if (d > RADIO_MOUSE) continue;
          const t = 1 - d / RADIO_MOUSE;
          ctx!.strokeStyle = `rgba(18, 150, 220, ${(t * 0.5).toFixed(3)})`;
          ctx!.lineWidth = 1.1;
          ctx!.beginPath();
          ctx!.moveTo(mouse.x, mouse.y);
          ctx!.lineTo(p.x, p.y);
          ctx!.stroke();
        }
      }

      // Puntos.
      for (const p of puntos) {
        ctx!.fillStyle = p.celeste ? "rgba(18, 181, 245, 0.75)" : "rgba(6, 55, 194, 0.45)";
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    // Un punto dentro de la zona sale por el borde más cercano; uno que se acerca por fuera se desvía suavemente.
    function respetarZona(p: Punto, z: Rect) {
      const dentro = p.x > z.l && p.x < z.r && p.y > z.t && p.y < z.b;
      if (dentro) {
        const bordes: [number, number, number][] = [
          [p.x - z.l, -1, 0],
          [z.r - p.x, 1, 0],
          [p.y - z.t, 0, -1],
          [z.b - p.y, 0, 1],
        ];
        const [, nx, ny] = bordes.reduce((m, b) => (b[0] < m[0] ? b : m));
        p.vx += nx * 0.09;
        p.vy += ny * 0.09;
        return;
      }
      const cx = Math.min(Math.max(p.x, z.l), z.r);
      const cy = Math.min(Math.max(p.y, z.t), z.b);
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 24) {
        const f = (1 - d / 24) * 0.05;
        p.vx += (dx / d) * f;
        p.vy += (dy / d) * f;
      }
    }

    function mover(z: Rect | null) {
      for (const p of puntos) {
        if (mouse.activo) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < RADIO_MOUSE && d > 1) {
            const f = (1 - d / RADIO_MOUSE) * 0.012;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
          }
        }
        if (z) respetarZona(p, z);
        // Rozamiento suave hacia la deriva base, para que la atracción y el empuje no acumulen velocidad.
        const v = Math.hypot(p.vx, p.vy);
        if (v > 0.4) {
          p.vx *= 0.95;
          p.vy *= 0.95;
        }
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = ancho + 10;
        else if (p.x > ancho + 10) p.x = -10;
        if (p.y < -10) p.y = alto + 10;
        else if (p.y > alto + 10) p.y = -10;
      }
    }

    function bucle() {
      const objetivo = panel!.dataset.estado === "enviando" ? 1 : 0;
      intensidad += (objetivo - intensidad) * 0.08;
      const z = rectZona();
      mover(z);
      dibujar(z);
      frame = requestAnimationFrame(bucle);
    }

    // Movimiento reducido: sin animación, así que los puntos que caen en la zona simplemente no se dibujan.
    function dibujarQuieto() {
      const z = rectZona();
      if (z) puntos = puntos.filter((p) => !(p.x > z.l && p.x < z.r && p.y > z.t && p.y < z.b));
      dibujar(z);
    }

    function iniciar() {
      cancelAnimationFrame(frame);
      if (quieto) dibujarQuieto();
      else if (document.visibilityState === "visible") frame = requestAnimationFrame(bucle);
    }

    const alMover = (e: PointerEvent) => {
      const r = panel.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.activo = e.pointerType === "mouse";
    };
    const alSalir = () => {
      mouse.activo = false;
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === "visible") iniciar();
      else cancelAnimationFrame(frame);
    };

    medir();
    iniciar();
    const observador = new ResizeObserver(() => {
      medir();
      if (quieto) dibujarQuieto();
    });
    observador.observe(panel);
    panel.addEventListener("pointermove", alMover);
    panel.addEventListener("pointerleave", alSalir);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      cancelAnimationFrame(frame);
      observador.disconnect();
      panel.removeEventListener("pointermove", alMover);
      panel.removeEventListener("pointerleave", alSalir);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [zona]);

  return <canvas ref={ref} className="login-red" aria-hidden="true" />;
}
