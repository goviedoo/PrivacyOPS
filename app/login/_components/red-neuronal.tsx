"use client";

import { useEffect, useRef } from "react";

// Red de puntos unidos que flota detrás del panel de marca del login. Los puntos derivan despacio; los cercanos se
// unen con una línea que se desvanece con la distancia. El mouse actúa como un nodo más: se conecta con los puntos
// de su alrededor y los atrae suavemente. Colores del isotipo (azul #0637C2 y celeste #12B5F5), en baja opacidad
// para no competir con el texto.
// Rendimiento: un canvas, un solo rAF, pausa con la pestaña oculta. Con movimiento reducido se dibuja una vez, quieta.

type Punto = { x: number; y: number; vx: number; vy: number; r: number; celeste: boolean };

const DISTANCIA_ENLACE = 120; // px: hasta dónde se unen dos puntos
const RADIO_MOUSE = 180; // px: alcance del mouse
const DENSIDAD = 5500; // px² por punto
const MAX_PUNTOS = 180;

export function RedNeuronal() {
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

    function dibujar() {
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

    function mover() {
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
        // Rozamiento suave hacia la deriva base, para que la atracción no acumule velocidad.
        const v = Math.hypot(p.vx, p.vy);
        if (v > 0.6) {
          p.vx *= 0.96;
          p.vy *= 0.96;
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
      mover();
      dibujar();
      frame = requestAnimationFrame(bucle);
    }

    function iniciar() {
      cancelAnimationFrame(frame);
      if (quieto) dibujar();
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
      if (quieto) dibujar();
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
  }, []);

  return <canvas ref={ref} className="login-red" aria-hidden="true" />;
}
