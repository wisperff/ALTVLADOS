'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { dampPoint, motionDelta, type MotionPoint } from '@/lib/motion';

export function AmbientStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = ref.current;

    if (!stage) return;

    const photo = stage.querySelector<HTMLElement>('.hero-photo-layer');
    const symbol = stage.querySelector<HTMLElement>('.hero-symbol-layer');

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    );

    const desktop = window.matchMedia(
      '(min-width: 768px) and (hover: hover) and (pointer: fine)',
    );

    let mounted = true;
    let visible = false;
    let tracking = false;
    let watchingViewport = false;
    let moved = false;
    let frame: number | null = null;
    let viewportFrame: number | null = null;
    let geometry: DOMRect | null = null;
    let point: { x: number; y: number } | null = null;
    let targetDirty = false;
    let previousFrame = 0;
    const current: MotionPoint = { x: 0, y: 0 };
    const target: MotionPoint = { x: 0, y: 0 };
    let observer: IntersectionObserver | null = null;

    const reset = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      point = null;
      geometry = null;
      targetDirty = false;
      previousFrame = 0;
      current.x = current.y = target.x = target.y = 0;
      if (moved) {
        photo?.style.removeProperty('transform');
        symbol?.style.removeProperty('transform');
        moved = false;
      }
    };

    const update = (now: number) => {
      frame = null;
      if (!mounted || !tracking || !photo || !symbol) return;
      if (targetDirty && point) {
        targetDirty = false;
        geometry ||= stage.getBoundingClientRect();
        if (geometry.width <= 0 || geometry.height <= 0) { reset(); return; }
        const clamp = (value: number) => Math.max(-1, Math.min(1, value));
        target.x = clamp((point.x - geometry.left) / geometry.width * 2 - 1) * 5;
        target.y = clamp((point.y - geometry.top) / geometry.height * 2 - 1) * 5;
      }
      const moving = dampPoint(current, target, motionDelta(now, previousFrame));
      previousFrame = now;
      if (!moving && current.x === 0 && current.y === 0) {
        if (moved) {
          photo.style.removeProperty('transform');
          symbol.style.removeProperty('transform');
          moved = false;
        }
      } else {
        const x = Number(current.x.toFixed(3));
        const y = Number(current.y.toFixed(3));
        photo.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        symbol.style.transform = `translate3d(${-x}px, ${-y}px, 0)`;
        moved = true;
      }
      if (moving) frame = window.requestAnimationFrame(update);
      else previousFrame = 0;
    };

    const queueFrame = () => {
      if (!mounted || !tracking || frame !== null || (!targetDirty && current.x === target.x && current.y === target.y)) return;
      previousFrame = 0;
      frame = window.requestAnimationFrame(update);
    };

    const returnToCenter = () => {
      point = null;
      geometry = null;
      targetDirty = false;
      target.x = target.y = 0;
      if (current.x === 0 && current.y === 0) reset();
      else queueFrame();
    };

    const onPointerMove = (event: Event) => {
      const pointer = event as PointerEvent;
      if (pointer.pointerType === 'touch') { reset(); return; }
      if (!tracking || !Number.isFinite(pointer.clientX) || !Number.isFinite(pointer.clientY)) return;
      point = { x: pointer.clientX, y: pointer.clientY };
      targetDirty = true;
      queueFrame();
    };

    const setTracking = (enabled: boolean) => {
      stage.dataset.parallax = enabled ? 'on' : 'off';
      if (tracking === enabled) return;
      tracking = enabled;
      if (enabled) {
        stage.addEventListener('pointermove', onPointerMove, { passive: true });
        stage.addEventListener('pointerleave', returnToCenter);
        stage.addEventListener('pointercancel', returnToCenter);
        window.addEventListener('blur', returnToCenter);
      } else {
        stage.removeEventListener('pointermove', onPointerMove);
        stage.removeEventListener('pointerleave', returnToCenter);
        stage.removeEventListener('pointercancel', returnToCenter);
        window.removeEventListener('blur', returnToCenter);
        reset();
      }
    };

    const watchViewport = (enabled: boolean) => {
      if (watchingViewport === enabled) return;
      watchingViewport = enabled;
      if (enabled) {
        window.addEventListener('scroll', invalidate, { passive: true });
        window.addEventListener('resize', invalidate, { passive: true });
      } else {
        window.removeEventListener('scroll', invalidate);
        window.removeEventListener('resize', invalidate);
        if (viewportFrame !== null) window.cancelAnimationFrame(viewportFrame);
        viewportFrame = null;
      }
    };

    const sync = () => {
      if (!mounted) return;
      const eligible = desktop.matches && !reducedMotion.matches && !document.hidden;
      const active = visible && eligible;
      stage.dataset.ambient = active ? 'running' : 'still';
      setTracking(active && !!photo && !!symbol);
      // IO owns visibility; the fallback alone needs viewport events while offscreen.
      watchViewport(eligible && (!observer || tracking));
    };

    const checkVisibility = () => {
      viewportFrame = null;
      if (!mounted) return;
      const rect = stage.getBoundingClientRect();
      visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      sync();
    };

    const invalidate = () => {
      if (!mounted) return;
      geometry = null;
      if (point) targetDirty = true;
      // With an observer, viewport changes invalidate only: the next pointer frame measures once.
      if (!observer && watchingViewport && viewportFrame === null && desktop.matches && !reducedMotion.matches && !document.hidden) {
        viewportFrame = window.requestAnimationFrame(checkVisibility);
      }
    };

    const onEnvironmentChange = () => {
      if (!observer && desktop.matches && !reducedMotion.matches && !document.hidden) checkVisibility();
      else sync();
    };

    const listen = (media: MediaQueryList) => {
      if (typeof media.addEventListener === 'function') media.addEventListener('change', onEnvironmentChange);
      else media.addListener(onEnvironmentChange);
      return () => {
        if (typeof media.removeEventListener === 'function') media.removeEventListener('change', onEnvironmentChange);
        else media.removeListener(onEnvironmentChange);
      };
    };
    const stopMotion = listen(reducedMotion);
    const stopDesktop = listen(desktop);
    document.addEventListener('visibilitychange', onEnvironmentChange);
    if (typeof window.IntersectionObserver === 'function') {
      try {
        observer = new window.IntersectionObserver(([entry]) => {
          if (!mounted || !entry) return;
          visible = entry.isIntersecting;
          sync();
        }, { threshold: 0.05 });
        observer.observe(stage);
      } catch {
        observer?.disconnect();
        observer = null;
      }
    }
    checkVisibility();
    const resize = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(invalidate) : null;
    resize?.observe(stage);
    const fontsSettled = () => { if (mounted) invalidate(); };
    void document.fonts?.ready.then(fontsSettled, fontsSettled);

    return () => {
      mounted = false;
      observer?.disconnect();
      resize?.disconnect();
      stopMotion();
      stopDesktop();
      document.removeEventListener('visibilitychange', onEnvironmentChange);
      watchViewport(false);
      setTracking(false);
      reset();
      stage.dataset.ambient = 'still';
    };
  }, []);

  return (
    <div
      ref={ref}
      className="hero-art ambient-stage"
      data-ambient="still"
      data-parallax="off"
    >
      {children}

      <div className="stage-decoration" aria-hidden="true">
        <span className="stage-light" />
        <span className="stage-corner stage-corner-top" />
        <span className="stage-corner stage-corner-bottom" />

        <span className="stage-signal">
          <i /><i /><i /><i /><i />
        </span>

        <span className="stage-scale">
          <i /><i /><i /><i /><i /><i /><i />
        </span>
      </div>
    </div>
  );
}
