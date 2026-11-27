"use client";

import { useEffect, useRef } from "react";

// Fondo de la cabecera de sección: líneas de onda que fluyen despacio, como un flujo de datos, en los azules y
// celestes del isotipo. El cursor actúa como un lente: las líneas cercanas se separan a su alrededor y se iluminan.
// Las líneas son más tenues a la izquierda, donde va el texto, y más visibles a la derecha.
// Rendimiento: un canvas y un solo rAF, en pausa con la pestaña oculta o la cabecera fuera de la vista.
// Con movimiento reducido se dibuja una vez, quieta.

const LINEAS = 9;
const PASO_X = 6; // px entre puntos de cada línea
const RADIO_X = 110; // px: alcance horizontal del lente
const RADIO_Y = 70; // px: alcance vertical del lente
const EMPUJE = 20; // px: cuánto se separan las líneas bajo el cursor
// Constantes de la gaussiana del lente, 1 / (2σ²), y su alcance útil: más allá de 3σ el empuje es menor que 0,25 px.
const INV_X = 1 / (2 * RADIO_X * RADIO_X);
const INV_Y = 1 / (2 * RADIO_Y * RADIO_Y);
const ALCANCE_X = 3 * RADIO_X;
const ALCANCE_Y = 3 * RADIO_Y;

export function OndasFondo() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const zona = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !zona || !ctx) return;

    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ancho = 0;
    let alto = 0;
    let frame = 0;
    let visible = true;
    let degradado: CanvasGradient | null = null; // el mismo para todas las líneas; cambia solo con el ancho
    let caja = zona.getBoundingClientRect(); // posición de la cabecera: se refresca al medir y al desplazar la página
    const mouse = { x: 0, y: 0, activo: false, fuerza: 0 };

    function medir() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      caja = zona!.getBoundingClientRect();
      ancho = caja.width;
      alto = caja.height;
      canvas!.width = Math.round(ancho * dpr);
      canvas!.height = Math.round(alto * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      degradado = ctx!.createLinearGradient(0, 0, ancho, 0);
      degradado.addColorStop(0, "rgba(6, 55, 194, 0.05)");
      degradado.addColorStop(0.45, "rgba(26, 120, 220, 0.16)");
      degradado.addColorStop(1, "rgba(18, 181, 245, 0.42)");
    }

    function dibujar(t: number) {
      ctx!.clearRect(0, 0, ancho, alto);
      // El lente entra y sale suave, sin saltos al cruzar el borde.
      mouse.fuerza += ((mouse.activo ? 1 : 0) - mouse.fuerza) * 0.08;
      const lente = mouse.fuerza > 0.01;
      ctx!.strokeStyle = degradado!;

      for (let i = 0; i < LINEAS; i++) {
        const base = alto * (0.12 + (0.8 * i) / (LINEAS - 1));
        const amplitud = 5 + i * 1.1;
        const k = 0.007 + i * 0.0006;
        const fase = i * 0.7;
        const vel = 0.00045 * (1 + i * 0.07);

        ctx!.lineWidth = i % 3 === 1 ? 1.5 : 1;
        ctx!.beginPath();

        for (let x = -PASO_X; x <= ancho + PASO_X; x += PASO_X) {
          let y = base + amplitud * Math.sin(x * k + t * vel + fase) + amplitud * 0.45 * Math.sin(x * k * 0.42 - t * vel * 0.7 + i);
          const dx = x - mouse.x;
          const dy = y - mouse.y;
          if (lente && Math.abs(dx) < ALCANCE_X && Math.abs(dy) < ALCANCE_Y) {
            const g = Math.exp(-(dx * dx * INV_X) - dy * dy * INV_Y);
            // tanh: la dirección del empuje cambia de forma continua al cruzar la altura del cursor (sin escalones).
            y += Math.tanh(dy / 18) * EMPUJE * g * mouse.fuerza;
          }
          if (x === -PASO_X) ctx!.moveTo(x, y);
          else ctx!.lineTo(x, y);
        }
        ctx!.stroke();
      }

      // Brillo bajo el cursor: un halo celeste muy suave que acompaña al lente.
      if (lente) {
        const halo = ctx!.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, RADIO_X * 1.4);
        halo.addColorStop(0, `rgba(18, 181, 245, ${(0.14 * mouse.fuerza).toFixed(3)})`);
        halo.addColorStop(1, "rgba(18, 181, 245, 0)");
        ctx!.fillStyle = halo;
        ctx!.fillRect(0, 0, ancho, alto);
      }
    }

    function bucle(t: number) {
      dibujar(t);
      frame = requestAnimationFrame(bucle);
    }

    function iniciar() {
      cancelAnimationFrame(frame);
      if (quieto) dibujar(0);
      else if (visible && document.visibilityState === "visible") frame = requestAnimationFrame(bucle);
    }

    const alMover = (e: PointerEvent) => {
      mouse.x = e.clientX - caja.left;
      mouse.y = e.clientY - caja.top;
      mouse.activo = e.pointerType === "mouse";
    };
    const alSalir = () => {
      mouse.activo = false;
    };
    // Un desplazamiento (ventana o contenedor) o un cambio de tamaño de la ventana mueve la cabecera respecto del cursor.
    const alDesplazar = () => {
      caja = zona.getBoundingClientRect();
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === "visible") iniciar();
      else cancelAnimationFrame(frame);
    };

    medir();
    iniciar();
    const redimension = new ResizeObserver(() => {
      medir();
      if (quieto) dibujar(0);
    });
    redimension.observe(zona);
    // Fuera de la vista (al bajar por la página) no se anima.
    const enVista = new IntersectionObserver(([entrada]) => {
      visible = entrada.isIntersecting;
      if (visible) iniciar();
      else cancelAnimationFrame(frame);
    });
    enVista.observe(zona);
    zona.addEventListener("pointermove", alMover);
    zona.addEventListener("pointerleave", alSalir);
    document.addEventListener("scroll", alDesplazar, { capture: true, passive: true });
    window.addEventListener("resize", alDesplazar);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      cancelAnimationFrame(frame);
      redimension.disconnect();
      enVista.disconnect();
      zona.removeEventListener("pointermove", alMover);
      zona.removeEventListener("pointerleave", alSalir);
      document.removeEventListener("scroll", alDesplazar, { capture: true });
      window.removeEventListener("resize", alDesplazar);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, []);

  return <canvas ref={ref} className="cabecera-ondas" aria-hidden="true" />;
}
