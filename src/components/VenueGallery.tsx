'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { assetPath } from '@/lib/assetPath';
import { VenueLightbox } from './VenueLightbox';

export type VenuePhoto = {
  src: string;
  alt: string;
  label: string;
};

function scrollStops(track: HTMLOListElement) {
  const end = Math.max(0, track.scrollWidth - track.clientWidth);
  const stops = [0];
  for (const slide of Array.from(track.children) as HTMLElement[]) {
    const left = Math.max(0, Math.min(slide.offsetLeft, end));
    if (left > stops[stops.length - 1] + 1 && left < end - 1) stops.push(left);
  }
  if (end > 1) stops.push(end);
  return stops;
}

function nearestIndex(track: HTMLOListElement, stops = scrollStops(track)) {
  let nearest = 0;
  for (let index = 1; index < stops.length; index++) {
    if (Math.abs(stops[index] - track.scrollLeft) <
        Math.abs(stops[nearest] - track.scrollLeft)) nearest = index;
  }
  return nearest;
}

export function VenueGallery({ photos }: { photos: readonly VenuePhoto[] }) {
  const trackId = useId();
  const trackRef = useRef<HTMLOListElement>(null);
  const selectedRef = useRef(0);
  const programmaticRef = useRef(false);
  const settledRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const draggedRef = useRef(false);
  const [navigation, setNavigation] = useState({ index: 0, last: Math.max(0, photos.length - 1) });
  const [position, setPosition] = useState({ first: 0, last: 0, progress: 0 });
  const [lightbox, setLightbox] = useState<{ index: number; opener: HTMLButtonElement } | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let width = track.clientWidth;
    let frame = 0;
    const syncVisiblePosition = () => {
      const end = Math.max(0, track.scrollWidth - track.clientWidth);
      const left = Math.max(0, Math.min(end, track.scrollLeft));
      const right = left + track.clientWidth;
      const slides = Array.from(track.children) as HTMLElement[];
      const gap = Number.parseFloat(window.getComputedStyle(track).columnGap) || 16;
      const visible = slides.flatMap((slide, index) => {
        const distance = (slides[index + 1]?.offsetLeft ?? slide.offsetLeft) - slide.offsetLeft || slide.offsetLeft - (slides[index - 1]?.offsetLeft ?? slide.offsetLeft);
        const slideWidth = slide.offsetWidth || Math.max(0, distance - gap) || track.clientWidth;
        return slide.offsetLeft + slideWidth > left + 1 && slide.offsetLeft < right - 1 ? [index] : [];
      });
      const first = visible[0] ?? 0;
      const last = visible[visible.length - 1] ?? first;
      const progress = end > 0 ? Math.round(left / end * 1000) / 1000 : 0;
      setPosition(previous => previous.first === first && previous.last === last && previous.progress === progress ? previous : { first, last, progress });
    };
    const updatePosition = (index: number, stops: number[]) => {
      selectedRef.current = index;
      const last = stops.length - 1;
      setNavigation(previous => previous.index === index && previous.last === last ? previous : { index, last });
    };
    const syncPosition = () => {
      const stops = scrollStops(track);
      updatePosition(nearestIndex(track, stops), stops);
    };
    const syncSelection = () => {
      clearTimeout(settledRef.current);
      programmaticRef.current = false;
      syncPosition();
      syncVisiblePosition();
    };
    const queueNativePosition = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        syncVisiblePosition();
        if (!programmaticRef.current) syncPosition();
      });
    };
    const onNativeInteraction = () => {
      programmaticRef.current = false;
      queueNativePosition();
    };
    // Reconcile a planned destination after smooth scrolling settles. Native
    // gestures track the actual position once per animation frame.
    const onScroll = () => {
      queueNativePosition();
      clearTimeout(settledRef.current);
      settledRef.current = setTimeout(syncSelection, 160);
    };
    const onResize = () => {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      clearTimeout(settledRef.current);
      const stops = scrollStops(track);
      const index = Math.max(0, Math.min(selectedRef.current, stops.length - 1));
      programmaticRef.current = false;
      updatePosition(index, stops);
      track.scrollTo({ left: stops[index], behavior: 'instant' });
      queueNativePosition();
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('pointerdown', onNativeInteraction, { passive: true });
    track.addEventListener('wheel', onNativeInteraction, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : undefined;
    observer?.observe(track);
    if (!observer) window.addEventListener('resize', onResize);
    queueNativePosition();
    return () => {
      clearTimeout(settledRef.current);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('pointerdown', onNativeInteraction);
      track.removeEventListener('wheel', onNativeInteraction);
    };
  }, [photos.length]);

  function select(index: number) {
    const track = trackRef.current;
    if (!track) return;
    const stops = scrollStops(track);
    const next = Math.max(0, Math.min(stops.length - 1, index));
    // Keep the destination synchronous so rapid clicks advance every time.
    clearTimeout(settledRef.current);
    programmaticRef.current = true;
    selectedRef.current = next;
    const last = stops.length - 1;
    setNavigation(previous => previous.index === next && previous.last === last ? previous : { index: next, last });
    track.scrollTo({
      left: stops[next],
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function step(direction: number) {
    const track = trackRef.current;
    const current = programmaticRef.current || !track ? selectedRef.current : nearestIndex(track);
    select(current + direction);
  }

  function onKeyDown(event: KeyboardEvent<HTMLOListElement>) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const targets: Record<string, number> = {
      Home: 0,
      End: scrollStops(event.currentTarget).length - 1,
    };
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && !(event.key in targets)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') step(event.key === 'ArrowLeft' ? -1 : 1);
    else select(targets[event.key]);
  }

  if (!photos.length) return null;

  const first = Math.min(position.first, photos.length - 1) + 1;
  const last = Math.min(position.last, photos.length - 1) + 1;
  const range = first === last ? String(first).padStart(2, '0') : `${String(first).padStart(2, '0')}–${String(last).padStart(2, '0')}`;

  return (
    <div className="venue-gallery venue-slider mt-6" role="region" aria-roledescription="слайдер" aria-label="Галерея пространства">
      <ol
        ref={trackRef}
        id={trackId}
        className="venue-slider-track"
        tabIndex={0}
        aria-label="Кадры пространства"
        onKeyDown={onKeyDown}
        onPointerDownCapture={(event) => {
          if (event.button !== 0 || event.isPrimary === false) {
            draggedRef.current = true;
            return;
          }
          draggedRef.current = false;
          pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMoveCapture={(event) => {
          const pointer = pointerRef.current;
          if (pointer?.id === event.pointerId && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 8) draggedRef.current = true;
        }}
        onPointerUpCapture={(event) => {
          const pointer = pointerRef.current;
          if (pointer?.id === event.pointerId) {
            if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 8) draggedRef.current = true;
            pointerRef.current = null;
          }
        }}
        onPointerCancelCapture={() => { pointerRef.current = null; draggedRef.current = true; }}
      >
        {photos.map((photo, index) => (
          <li key={photo.src} className="venue-slide" aria-label={`${photo.label} — кадр ${index + 1} из ${photos.length}`}>
            <figure className="gallery-card overflow-hidden border border-edge-subtle bg-panel">
              <button
                type="button"
                className="venue-photo-button"
                aria-label={`${photo.label} — открыть фото ${index + 1} из ${photos.length}`}
                onClick={(event) => {
                  if (draggedRef.current && event.detail !== 0) { event.preventDefault(); return; }
                  setLightbox({ index, opener: event.currentTarget });
                }}
              >
                <span className="venue-slide-image">
                  <Image src={assetPath(photo.src)} alt={photo.alt} fill loading="lazy" decoding="async" draggable={false} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, calc(100vw - 48px)" className="object-cover" />
                </span>
                <span className="venue-photo-caption" aria-hidden="true">
                  <span className="venue-photo-number">{String(index + 1).padStart(2, '0')} /</span>
                  <span className="venue-photo-label">{photo.label}</span>
                  <span className="venue-photo-zoom"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M10.5 7.5v6m-3-3h6" /></svg></span>
                </span>
              </button>
            </figure>
          </li>
        ))}
      </ol>
      {photos.length > 1 && (
        <div className="venue-slider-controls">
          <button type="button" className="venue-slider-button" aria-controls={trackId} aria-label="Назад — предыдущий кадр" disabled={navigation.index === 0} onClick={() => step(-1)}>Назад</button>
          <div className="venue-slider-position">
            <span className="venue-slider-counter" role="status" aria-live="polite" aria-atomic="true" aria-label={first === last ? `Показан кадр ${first} из ${photos.length}` : `Показаны кадры ${first}–${last} из ${photos.length}`}>{first === last ? 'КАДР' : 'КАДРЫ'} {range} / {String(photos.length).padStart(2, '0')}</span>
            <span className="venue-slider-progress" aria-hidden="true"><span style={{ transform: `scaleX(${position.progress})` }} /></span>
          </div>
          <button type="button" className="venue-slider-button" aria-controls={trackId} aria-label="Дальше — следующий кадр" disabled={navigation.index === navigation.last} onClick={() => step(1)}>Дальше</button>
        </div>
      )}
      {lightbox && <VenueLightbox photos={photos} initialIndex={lightbox.index} opener={lightbox.opener} onClose={() => setLightbox(null)} />}
    </div>
  );
}
