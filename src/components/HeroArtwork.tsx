'use client';

import { useEffect, useId, useRef } from 'react';
import { EyeGlyph, EYE_IRIS_CENTER, EYE_VIEW_BOX } from './EyeGlyph';
import './hero-eye.css';

const POINTER_QUERY = '(min-width: 768px) and (hover: hover) and (pointer: fine)';
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const [, , VIEW_WIDTH, VIEW_HEIGHT] = EYE_VIEW_BOX.split(' ').map(Number);
const clamp = (value: number) => Math.max(-3, Math.min(3, value));
const quantize = (value: number) => Math.round(value * 2) / 2;
const randomDelay = (minimum: number, maximum: number) => minimum + Math.random() * (maximum - minimum);
type EyeGeometry = { x: number; y: number; xx: number; xy: number; yx: number; yy: number };

/** The transparent eye mark shares its geometry with the static brand and favicon. */
export function HeroArtwork({ label }: { label: string }) {
  const artwork = useRef<SVGSVGElement>(null);
  const pupil = useRef<SVGGElement>(null);
  const prefix = useId();

  useEffect(() => {
    const svg = artwork.current;
    const iris = pupil.current;
    const eyelid = svg?.querySelector<SVGGElement>('.hero-eye-blink');
    if (!svg || !iris || !eyelid) return;
    const stage = svg.closest('.hero-art') || svg;
    const pointer = window.matchMedia(POINTER_QUERY);
    const motion = window.matchMedia(MOTION_QUERY);
    let mounted = true;
    let active = false;
    let visible = false;
    let tracking = false;
    let scrollListening = false;
    let resizeListening = false;
    let frame: number | null = null;
    let viewportFrame: number | null = null;
    let idleTimer: number | null = null;
    let tremorTimer: number | null = null;
    let blinkTimer: number | null = null;
    let tremorUntil = 0;
    let nextBlink = 0;
    let point: { x: number; y: number } | null = null;
    let base = { x: 0, y: 0 };
    let tremor = { x: 0, y: 0 };
    let geometry: EyeGeometry | null = null;
    let observer: IntersectionObserver | null = null;

    function stopTremor() {
      if (tremorTimer !== null) window.clearTimeout(tremorTimer);
      tremorTimer = null;
      tremor = { x: 0, y: 0 };
    }

    function resetPosition() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      point = null;
      base = { x: 0, y: 0 };
      geometry = null;
      stopTremor();
      iris!.style.removeProperty('transform');
    }

    function measure(): EyeGeometry | null {
      try {
        const matrix = svg!.getScreenCTM?.();
        if (matrix) {
          const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
          if (Number.isFinite(determinant) && Math.abs(determinant) > .000001) {
            return {
              x: EYE_IRIS_CENTER.x * matrix.a + EYE_IRIS_CENTER.y * matrix.c + matrix.e,
              y: EYE_IRIS_CENTER.x * matrix.b + EYE_IRIS_CENTER.y * matrix.d + matrix.f,
              xx: matrix.d / determinant, xy: -matrix.c / determinant,
              yx: -matrix.b / determinant, yy: matrix.a / determinant,
            };
          }
        }
      } catch { /* Older embedded SVG engines use the equivalent contain geometry. */ }
      const rect = svg!.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const scale = Math.min(rect.width / VIEW_WIDTH, rect.height / VIEW_HEIGHT);
      return {
        x: rect.left + (rect.width - VIEW_WIDTH * scale) / 2 + EYE_IRIS_CENTER.x * scale,
        y: rect.top + (rect.height - VIEW_HEIGHT * scale) / 2 + EYE_IRIS_CENTER.y * scale,
        xx: 1 / scale, xy: 0, yx: 0, yy: 1 / scale,
      };
    }

    function update() {
      frame = null;
      if (!mounted || !active) return;
      geometry ||= measure();
      if (!geometry) return;
      if (point) {
        base = {
          x: quantize(clamp((point.x - geometry.x) / 140 * 3)),
          y: quantize(clamp((point.y - geometry.y) / 140 * 3)),
        };
      }
      // Motion is bounded in screen pixels, independent of the SVG's responsive scale.
      const x = clamp(base.x + tremor.x);
      const y = clamp(base.y + tremor.y);
      const dx = Math.round((x * geometry.xx + y * geometry.xy) * 1000) / 1000;
      const dy = Math.round((x * geometry.yx + y * geometry.yy) * 1000) / 1000;
      iris!.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }

    function scheduleUpdate() {
      if (mounted && active && frame === null) frame = window.requestAnimationFrame(update);
    }

    function runTremor() {
      tremorTimer = null;
      if (!mounted || !active || !tracking) return;
      if (window.performance.now() >= tremorUntil) {
        tremor = { x: 0, y: 0 };
        scheduleUpdate();
        return;
      }
      tremor = { x: Math.random() < .5 ? -.5 : .5, y: Math.random() < .5 ? -.5 : .5 };
      scheduleUpdate();
      tremorTimer = window.setTimeout(runTremor, Math.min(40, tremorUntil - window.performance.now()));
    }

    function blink() {
      if (blinkTimer !== null) return;
      eyelid!.style.transform = 'scaleY(0.06)';
      blinkTimer = window.setTimeout(() => {
        blinkTimer = null;
        if (mounted) eyelid!.style.removeProperty('transform');
      }, 70);
      nextBlink = window.performance.now() + randomDelay(7000, 11000);
    }

    function scheduleIdle() {
      if (!mounted || !active || idleTimer !== null) return;
      idleTimer = window.setTimeout(() => {
        idleTimer = null;
        if (!mounted || !active) return;
        point = null;
        stopTremor();
        const offset = () => (Math.random() < .5 ? -1 : 1) * (1 + Math.floor(Math.random() * 3));
        base = { x: offset(), y: offset() };
        if (window.performance.now() >= nextBlink) blink();
        scheduleUpdate();
        scheduleIdle();
      }, randomDelay(800, 2500));
    }

    function onPointerMove(event: Event) {
      const cursor = event as PointerEvent;
      if (!tracking || cursor.pointerType === 'touch' || !Number.isFinite(cursor.clientX) || !Number.isFinite(cursor.clientY)) return;
      point = { x: cursor.clientX, y: cursor.clientY };
      tremorUntil = window.performance.now() + 160;
      if (tremorTimer === null) {
        tremorTimer = window.setTimeout(runTremor, 40);
      }
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = null;
      scheduleIdle();
      scheduleUpdate();
    }

    function setTracking(enabled: boolean) {
      if (tracking === enabled) return;
      tracking = enabled;
      if (enabled) {
        stage.addEventListener('pointermove', onPointerMove, { passive: true });
        stage.addEventListener('pointerleave', resetPosition);
        stage.addEventListener('pointercancel', resetPosition);
        window.addEventListener('blur', resetPosition);
      } else {
        stage.removeEventListener('pointermove', onPointerMove);
        stage.removeEventListener('pointerleave', resetPosition);
        stage.removeEventListener('pointercancel', resetPosition);
        window.removeEventListener('blur', resetPosition);
        resetPosition();
      }
    }

    function syncViewportListeners() {
      const fallback = !observer && !motion.matches && !document.hidden;
      const scroll = mounted && (tracking || fallback);
      const resize = mounted && (active || fallback);
      if (scroll !== scrollListening) {
        scrollListening = scroll;
        if (scroll) window.addEventListener('scroll', onViewportChange, { passive: true });
        else window.removeEventListener('scroll', onViewportChange);
      }
      if (resize !== resizeListening) {
        resizeListening = resize;
        if (resize) window.addEventListener('resize', onViewportChange, { passive: true });
        else window.removeEventListener('resize', onViewportChange);
      }
    }

    function sync() {
      if (!mounted) return;
      const enabled = visible && !motion.matches && !document.hidden;
      if (active !== enabled) {
        active = enabled;
        if (enabled) {
          nextBlink = window.performance.now() + randomDelay(7000, 11000);
          scheduleIdle();
        } else {
          if (idleTimer !== null) window.clearTimeout(idleTimer);
          if (blinkTimer !== null) window.clearTimeout(blinkTimer);
          idleTimer = blinkTimer = null;
          eyelid!.style.removeProperty('transform');
          resetPosition();
        }
      }
      svg!.dataset.eyeMotion = enabled ? 'on' : 'off';
      setTracking(enabled && pointer.matches);
      if (!enabled && viewportFrame !== null) {
        window.cancelAnimationFrame(viewportFrame);
        viewportFrame = null;
      }
      syncViewportListeners();
    }

    function checkVisibility() {
      viewportFrame = null;
      if (!mounted) return;
      const rect = svg!.getBoundingClientRect();
      visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      sync();
    }

    function onViewportChange() {
      if (!mounted) return;
      resetPosition();
      if (!observer && !motion.matches && !document.hidden && viewportFrame === null) {
        viewportFrame = window.requestAnimationFrame(checkVisibility);
      }
    }

    function onEnvironmentChange() {
      if (!mounted) return;
      if (motion.matches || document.hidden) sync();
      else checkVisibility();
    }

    const listen = (media: MediaQueryList) => {
      if (typeof media.addEventListener === 'function') media.addEventListener('change', onEnvironmentChange);
      else media.addListener(onEnvironmentChange);
      return () => {
        if (typeof media.removeEventListener === 'function') media.removeEventListener('change', onEnvironmentChange);
        else media.removeListener(onEnvironmentChange);
      };
    };
    const stopPointer = listen(pointer);
    const stopMotion = listen(motion);
    document.addEventListener('visibilitychange', onEnvironmentChange);
    if (typeof window.IntersectionObserver === 'function') {
      try {
        observer = new window.IntersectionObserver(([entry]) => {
          if (!mounted || !entry) return;
          visible = entry.isIntersecting;
          sync();
        }, { threshold: .02 });
        observer.observe(svg);
      } catch {
        observer?.disconnect();
        observer = null;
      }
    }
    checkVisibility();
    const resize = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(() => {
      if (mounted && active) resetPosition();
    }) : null;
    resize?.observe(svg);
    const fontsSettled = () => { if (mounted && active) resetPosition(); };
    void document.fonts?.ready.then(fontsSettled, fontsSettled);

    return () => {
      mounted = false;
      active = false;
      observer?.disconnect();
      resize?.disconnect();
      stopPointer();
      stopMotion();
      document.removeEventListener('visibilitychange', onEnvironmentChange);
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (viewportFrame !== null) window.cancelAnimationFrame(viewportFrame);
      setTracking(false);
      syncViewportListeners();
      resetPosition();
      eyelid.style.removeProperty('transform');
      svg.dataset.eyeMotion = 'off';
    };
  }, []);

  return (
    <svg ref={artwork} className="hero-image hero-artwork" data-eye-motion="off" xmlns="http://www.w3.org/2000/svg" viewBox={EYE_VIEW_BOX} preserveAspectRatio="xMidYMid meet" fill="none" role="img" aria-label={label} focusable="false">
      <title>Altzavod — свой взгляд на музыку</title>
      <desc>Графический глаз с концентрическими кольцами и расходящимися трафаретными лучами.</desc>
      <EyeGlyph id={prefix} pupilRef={pupil} blinkClassName="hero-eye-blink" pupilClassName="hero-eye-pupil" ink="#09090b" paper="#f4f4f5" />
    </svg>
  );
}
