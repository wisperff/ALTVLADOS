'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import type { VenueFeature } from '@/data/site';
import { assetPath } from '@/lib/assetPath';
import { Icon } from './Icon';
import { Reveal } from './Reveal';

export function VenueFeatureCard({
  feature,
  lead = false,
  delay = 0,
}: {
  feature: VenueFeature;
  lead?: boolean;
  delay?: number;
}) {
  const photoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const photo = photoRef.current;
    const card = photo?.parentElement;
    if (!photo || !card) return;

    const pointer = window.matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let mounted = true;
    let visible = false;
    let tracking = false;
    let watchingViewport = false;
    let moved = false;
    let frame: number | null = null;
    let viewportFrame: number | null = null;
    let geometry: DOMRect | null = null;
    let point: { x: number; y: number } | null = null;
    let observer: IntersectionObserver | null = null;

    const reset = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      point = null;
      geometry = null;
      if (moved) photo.style.removeProperty('transform');
      moved = false;
    };

    const update = () => {
      frame = null;
      if (!mounted || !tracking || !point) return;
      geometry ||= card.getBoundingClientRect();
      if (geometry.width <= 0 || geometry.height <= 0) { reset(); return; }
      const clamp = (value: number) => Math.max(-1, Math.min(1, value));
      const x = Number((clamp((point.x - geometry.left) / geometry.width * 2 - 1) * 6).toFixed(3));
      const y = Number((clamp((point.y - geometry.top) / geometry.height * 2 - 1) * 6).toFixed(3));
      photo.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      moved = true;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') { reset(); return; }
      if (!tracking || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      point = { x: event.clientX, y: event.clientY };
      if (frame === null) frame = window.requestAnimationFrame(update);
    };

    const onPointerStart = (event: PointerEvent) => {
      if (!tracking || event.pointerType === 'touch') { reset(); return; }
      geometry = card.getBoundingClientRect();
      onPointerMove(event);
    };

    const setTracking = (enabled: boolean) => {
      card.dataset.venueParallax = enabled ? 'on' : 'off';
      if (tracking === enabled) return;
      tracking = enabled;
      if (enabled) {
        card.addEventListener('pointerenter', onPointerStart, { passive: true });
        card.addEventListener('pointerdown', onPointerStart, { passive: true });
        card.addEventListener('pointermove', onPointerMove, { passive: true });
        card.addEventListener('pointerleave', reset);
        card.addEventListener('pointercancel', reset);
        window.addEventListener('blur', reset);
      } else {
        card.removeEventListener('pointerenter', onPointerStart);
        card.removeEventListener('pointerdown', onPointerStart);
        card.removeEventListener('pointermove', onPointerMove);
        card.removeEventListener('pointerleave', reset);
        card.removeEventListener('pointercancel', reset);
        window.removeEventListener('blur', reset);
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
      const eligible = pointer.matches && !motion.matches && !document.hidden;
      setTracking(visible && eligible);
      // Offscreen viewport monitoring is necessary only without a working IO.
      watchViewport(eligible && (!observer || tracking));
    };

    const checkVisibility = () => {
      viewportFrame = null;
      if (!mounted) return;
      const rect = card.getBoundingClientRect();
      visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      sync();
    };

    const invalidate = () => {
      if (!mounted) return;
      reset();
      if (!observer && watchingViewport && viewportFrame === null && pointer.matches && !motion.matches && !document.hidden) {
        viewportFrame = window.requestAnimationFrame(checkVisibility);
      }
    };

    const onEnvironmentChange = () => {
      if (!observer && pointer.matches && !motion.matches && !document.hidden) checkVisibility();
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

    const stopPointer = listen(pointer);
    const stopMotion = listen(motion);
    document.addEventListener('visibilitychange', onEnvironmentChange);
    if (typeof window.IntersectionObserver === 'function') {
      try {
        observer = new window.IntersectionObserver(([entry]) => {
          if (!mounted || !entry) return;
          visible = entry.isIntersecting;
          sync();
        }, { threshold: 0.02 });
        observer.observe(card);
      } catch {
        observer?.disconnect();
        observer = null;
      }
    }
    checkVisibility();
    const resize = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(invalidate) : null;
    resize?.observe(card);
    const fontsSettled = () => { if (mounted) invalidate(); };
    void document.fonts?.ready.then(fontsSettled, fontsSettled);

    return () => {
      mounted = false;
      observer?.disconnect();
      resize?.disconnect();
      stopPointer();
      stopMotion();
      document.removeEventListener('visibilitychange', onEnvironmentChange);
      watchViewport(false);
      setTracking(false);
      reset();
    };
  }, []);

  return (
    <Reveal delay={delay} className={`tonal-card venue-feature flex h-full min-w-0 flex-col${lead ? ' venue-feature-lead' : ''}`}>
      <div ref={photoRef} className="venue-feature-photo-layer" aria-hidden="true">
        <Image
          src={assetPath(feature.image)}
          alt=""
          fill
          sizes="(min-width: 1024px) 55vw, (min-width: 640px) 50vw, 100vw"
          className="venue-feature-photo"
          style={{ objectPosition: feature.objectPosition || '50% 50%' }}
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="venue-feature-content">
        <Icon name={feature.icon} className="venue-feature-icon h-7 w-7" />
        <div className="venue-feature-body">
          <h3 className="venue-feature-title text-lg font-semibold tracking-tight">{feature.title}</h3>
          <p className="venue-feature-copy text-sm leading-relaxed">{feature.description}</p>
        </div>
      </div>
    </Reveal>
  );
}
