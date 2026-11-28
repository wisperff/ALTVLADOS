'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { assetPath } from '@/lib/assetPath';

type VenuePhoto = {
  src: string;
  alt: string;
  label: string;
};

function nearestIndex(track: HTMLOListElement) {
  const slides = Array.from(track.children) as HTMLElement[];
  let nearest = 0;
  for (let index = 1; index < slides.length; index++) {
    if (Math.abs(slides[index].offsetLeft - track.scrollLeft) <
        Math.abs(slides[nearest].offsetLeft - track.scrollLeft)) nearest = index;
  }
  return nearest;
}

export function VenueGallery({ photos }: { photos: readonly VenuePhoto[] }) {
  const trackId = useId();
  const trackRef = useRef<HTMLOListElement>(null);
  const selectedRef = useRef(0);
  const programmaticRef = useRef(false);
  const settledRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let width = track.clientWidth;
    let frame = 0;
    const syncPosition = () => {
      const nearest = nearestIndex(track);
      selectedRef.current = nearest;
      setSelected(nearest);
    };
    const syncSelection = () => {
      clearTimeout(settledRef.current);
      programmaticRef.current = false;
      syncPosition();
    };
    const queueNativePosition = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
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
      if (!programmaticRef.current) queueNativePosition();
      clearTimeout(settledRef.current);
      settledRef.current = setTimeout(syncSelection, 160);
    };
    const onResize = () => {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      clearTimeout(settledRef.current);
      const slide = track.children[selectedRef.current] as HTMLElement | undefined;
      if (slide) track.scrollTo({ left: slide.offsetLeft, behavior: 'instant' });
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('pointerdown', onNativeInteraction, { passive: true });
    track.addEventListener('wheel', onNativeInteraction, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : undefined;
    observer?.observe(track);
    if (!observer) window.addEventListener('resize', onResize);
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
    const next = Math.max(0, Math.min(photos.length - 1, index));
    const slide = track?.children[next] as HTMLElement | undefined;
    if (!track || !slide) return;
    // Keep the destination synchronous so rapid clicks advance every time.
    clearTimeout(settledRef.current);
    programmaticRef.current = true;
    selectedRef.current = next;
    setSelected(next);
    track.scrollTo({
      left: slide.offsetLeft,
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
      End: photos.length - 1,
    };
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && !(event.key in targets)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') step(event.key === 'ArrowLeft' ? -1 : 1);
    else select(targets[event.key]);
  }

  if (!photos.length) return null;

  return (
    <div className="venue-gallery venue-slider mt-6" role="region" aria-roledescription="слайдер" aria-label="Галерея пространства">
      <ol ref={trackRef} id={trackId} className="venue-slider-track" tabIndex={0} aria-label="Кадры пространства" onKeyDown={onKeyDown}>
        {photos.map((photo, index) => (
          <li key={photo.src} className="venue-slide" aria-label={`Кадр ${index + 1} из ${photos.length}`}>
            <figure className="gallery-card overflow-hidden border border-edge-subtle bg-panel">
              <div className="venue-slide-image">
                <Image src={assetPath(photo.src)} alt={photo.alt} fill sizes="(min-width: 1280px) 1152px, calc(100vw - 48px)" className="object-contain" />
              </div>
              <figcaption className="venue-slide-caption">{photo.label}</figcaption>
            </figure>
          </li>
        ))}
      </ol>
      {photos.length > 1 && (
        <div className="venue-slider-controls">
          <button type="button" className="venue-slider-button" aria-controls={trackId} aria-label="Назад — предыдущий кадр" disabled={selected === 0} onClick={() => step(-1)}>Назад</button>
          <p className="venue-slider-count" role="status" aria-atomic="true"><span className="sr-only">Кадр </span>{selected + 1} / {photos.length}</p>
          <button type="button" className="venue-slider-button" aria-controls={trackId} aria-label="Дальше — следующий кадр" disabled={selected === photos.length - 1} onClick={() => step(1)}>Дальше</button>
        </div>
      )}
    </div>
  );
}
