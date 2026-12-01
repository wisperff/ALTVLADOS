'use client';

import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { dampPoint, motionDelta, type MotionPoint } from '@/lib/motion';
import { EyeGlyph, EYE_APERTURE_CENTER, EYE_IRIS_CENTER, EYE_MOTION_BOUNDS, EYE_MOTION_DEPTH, EYE_VIEW_BOX } from './EyeGlyph';
import './hero-eye.css';

const POINTER_QUERY = '(min-width: 768px) and (hover: hover) and (pointer: fine)';
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const [, , VIEW_WIDTH, VIEW_HEIGHT] = EYE_VIEW_BOX.split(' ').map(Number);
const randomDelay = (minimum: number, maximum: number) => minimum + Math.random() * (maximum - minimum);
type EyeGeometry = { x: number; y: number; xx: number; xy: number; yx: number; yy: number };

/** The transparent eye mark shares its geometry with the static brand and favicon. */
export function HeroArtwork({ label }: { label: string }) {
  const artwork = useRef<SVGSVGElement>(null);
  const outerPupil = useRef<SVGGElement>(null);
  const pupil = useRef<SVGGElement>(null);
  const prefix = useId();

  useEffect(() => {
    const svg = artwork.current;
    const outerIris = outerPupil.current;
    const iris = pupil.current;
    const eyelid = svg?.querySelector<SVGGElement>('.hero-eye-blink');
    if (!svg || !outerIris || !iris || !eyelid) return;
    const stage = svg.closest('.hero-art') || svg;
    const pointer = window.matchMedia(POINTER_QUERY);
    const motion = window.matchMedia(MOTION_QUERY);
    let mounted = true;
    let active = false;
    let visible = false;
    let tracking = false;
    let scrollListening = false;
    let resizeListening = false;
    let blurred = false;
    let cursorAway = false;
    let hasPointer = false;
    let pointerPending = false;
    let frame: number | null = null;
    let viewportFrame: number | null = null;
    let idleTimer: number | null = null;
    let blinkTimer: number | null = null;
    let blinkCleanupTimer: number | null = null;
    let previousFrame = 0;
    const point: MotionPoint = { x: 0, y: 0 };
    const current: MotionPoint = { x: 0, y: 0 };
    const target: MotionPoint = { x: 0, y: 0 };
    let geometry: EyeGeometry | null = null;
    let observer: IntersectionObserver | null = null;

    function stopIdle() {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = null;
    }

    function stopBlink() {
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (blinkCleanupTimer !== null) window.clearTimeout(blinkCleanupTimer);
      blinkTimer = blinkCleanupTimer = null;
      delete eyelid!.dataset.blinking;
    }

    function resetPosition() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      previousFrame = 0;
      hasPointer = pointerPending = false;
      current.x = current.y = target.x = target.y = 0;
      geometry = null;
      outerIris!.style.removeProperty('transform');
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

    function update(now: number) {
      frame = null;
      if (!mounted || !active) return;
      if (pointerPending) {
        geometry ||= measure();
        if (geometry) {
          const x = point.x - geometry.x;
          const y = point.y - geometry.y;
          const localX = (x * geometry.xx + y * geometry.xy) / 490;
          const localY = (x * geometry.yx + y * geometry.yy) / 490;
          const radius = Math.hypot(localX, localY);
          const saturation = radius > 0 ? Math.tanh(radius) * .9999 / radius : 0;
          target.x = localX * saturation * EYE_MOTION_BOUNDS.x;
          target.y = localY * saturation * EYE_MOTION_BOUNDS.y;
        }
        pointerPending = false;
      }
      const moving = dampPoint(current, target, motionDelta(now, previousFrame));
      outerIris!.style.transform = `translate3d(${current.x * EYE_MOTION_DEPTH.outer}px, ${current.y * EYE_MOTION_DEPTH.outer}px, 0)`;
      iris!.style.transform = `translate3d(${current.x * EYE_MOTION_DEPTH.inner}px, ${current.y * EYE_MOTION_DEPTH.inner}px, 0)`;
      previousFrame = moving ? now : 0;
      if (moving) frame = window.requestAnimationFrame(update);
    }

    function scheduleUpdate() {
      if (mounted && active && frame === null) {
        previousFrame = 0;
        frame = window.requestAnimationFrame(update);
      }
    }

    function center() {
      hasPointer = pointerPending = false;
      target.x = target.y = 0;
      geometry = null;
      scheduleUpdate();
    }

    function finishBlink() {
      if (blinkCleanupTimer !== null) window.clearTimeout(blinkCleanupTimer);
      blinkCleanupTimer = null;
      delete eyelid!.dataset.blinking;
      scheduleBlink();
    }

    function onAnimationEnd(event: AnimationEvent) {
      if (event.target === eyelid && event.animationName === 'hero-eye-blink') finishBlink();
    }

    function startBlink(manual = false) {
      if (!mounted || !active || blurred || document.hidden || motion.matches || (!manual && cursorAway) || blinkCleanupTimer !== null || eyelid!.dataset.blinking === 'true') return;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      blinkTimer = null;
      eyelid!.dataset.blinking = 'true';
      blinkCleanupTimer = window.setTimeout(finishBlink, 230);
    }

    function onStageClick() {
      startBlink(true);
    }

    function scheduleBlink() {
      if (!mounted || !active || blurred || cursorAway || blinkTimer !== null || blinkCleanupTimer !== null) return;
      blinkTimer = window.setTimeout(() => {
        blinkTimer = null;
        startBlink();
      }, randomDelay(7000, 11000));
    }

    function scheduleIdle(first = true) {
      if (!mounted || !active || blurred || cursorAway || idleTimer !== null) return;
      idleTimer = window.setTimeout(() => {
        idleTimer = null;
        if (!mounted || !active || blurred || cursorAway) return;
        hasPointer = pointerPending = false;
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() < .35 ? 0 : randomDelay(.12, .35);
        target.x = Math.cos(angle) * radius * EYE_MOTION_BOUNDS.x;
        target.y = Math.sin(angle) * radius * EYE_MOTION_BOUNDS.y;
        scheduleUpdate();
        scheduleIdle(false);
      }, first ? randomDelay(2500, 3500) : randomDelay(2500, 4500));
    }

    function onPointerMove(event: Event) {
      const cursor = event as PointerEvent;
      if (!tracking || cursor.pointerType === 'touch' || !Number.isFinite(cursor.clientX) || !Number.isFinite(cursor.clientY)) return;
      point.x = cursor.clientX;
      point.y = cursor.clientY;
      hasPointer = pointerPending = true;
      cursorAway = false;
      svg!.dataset.eyeMotion = 'on';
      stopIdle();
      scheduleIdle();
      scheduleBlink();
      scheduleUpdate();
    }

    function onPointerLeave() {
      if (!mounted || !active) return;
      cursorAway = true;
      svg!.dataset.eyeMotion = 'off';
      stopIdle();
      stopBlink();
      center();
    }

    function onBlur() {
      if (!mounted) return;
      blurred = true;
      stopIdle();
      stopBlink();
      center();
      sync();
    }

    function onFocus() {
      if (!mounted) return;
      blurred = cursorAway = false;
      onEnvironmentChange();
    }

    function setTracking(enabled: boolean) {
      if (tracking === enabled) return;
      tracking = enabled;
      if (enabled) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('mouseleave', onPointerLeave);
        window.addEventListener('pointercancel', onPointerLeave);
      } else {
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('mouseleave', onPointerLeave);
        window.removeEventListener('pointercancel', onPointerLeave);
        center();
      }
    }

    function syncViewportListeners() {
      const fallback = !observer && !motion.matches && !document.hidden && !blurred;
      const scroll = mounted && (tracking || fallback);
      const resize = mounted && ((active && !blurred) || fallback);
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
        if (!enabled) {
          stopIdle();
          stopBlink();
          resetPosition();
        }
      }
      svg!.dataset.eyeMotion = enabled && !blurred && !cursorAway ? 'on' : 'off';
      setTracking(enabled && pointer.matches && !blurred);
      if (enabled && !blurred && !cursorAway) {
        scheduleIdle();
        scheduleBlink();
      }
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
      geometry = null;
      if (active && hasPointer) {
        pointerPending = true;
        scheduleUpdate();
      }
      if (!observer && !motion.matches && !document.hidden && !blurred && viewportFrame === null) {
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
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    eyelid.addEventListener('animationend', onAnimationEnd);
    stage.addEventListener('click', onStageClick, { passive: true });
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
      if (mounted) onViewportChange();
    }) : null;
    resize?.observe(svg);
    const fontsSettled = () => { if (mounted) onViewportChange(); };
    void document.fonts?.ready.then(fontsSettled, fontsSettled);

    return () => {
      mounted = false;
      active = false;
      observer?.disconnect();
      resize?.disconnect();
      stopPointer();
      stopMotion();
      document.removeEventListener('visibilitychange', onEnvironmentChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      eyelid.removeEventListener('animationend', onAnimationEnd);
      stage.removeEventListener('click', onStageClick);
      stopIdle();
      stopBlink();
      if (viewportFrame !== null) window.cancelAnimationFrame(viewportFrame);
      setTracking(false);
      syncViewportListeners();
      resetPosition();
      svg.dataset.eyeMotion = 'off';
    };
  }, []);

  return (
    <svg ref={artwork} className="hero-image hero-artwork" data-eye-motion="off" xmlns="http://www.w3.org/2000/svg" viewBox={EYE_VIEW_BOX} preserveAspectRatio="xMidYMid meet" fill="none" role="img" aria-label={label} focusable="false" style={{ '--eye-blink-x': `${EYE_APERTURE_CENTER.x}px`, '--eye-blink-y': `${EYE_APERTURE_CENTER.y}px` } as CSSProperties}>
      <title>Altzavod — свой взгляд на музыку</title>
      <desc>Графический глаз с концентрическими кольцами и расходящимися трафаретными лучами.</desc>
      <EyeGlyph id={prefix} animated outerPupilRef={outerPupil} pupilRef={pupil} blinkClassName="hero-eye-blink" outerPupilClassName="hero-eye-outer" pupilClassName="hero-eye-pupil" paper="#f4f4f5" />
    </svg>
  );
}
