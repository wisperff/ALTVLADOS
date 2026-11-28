'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { assetPath } from '@/lib/assetPath';

type VenuePhoto = {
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
  const [navigation, setNavigation] = useState({ index: 0, last: Math.max(0, photos.length - 1) });

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let width = track.clientWidth;
    let frame = 0;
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
      const stops = scrollStops(track);
      const index = Math.max(0, Math.min(selectedRef.current, stops.length - 1));
      programmaticRef.current = false;
      updatePosition(index, stops);
      track.scrollTo({ left: stops[index], behavior: 'instant' });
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

  return (
    <div className="venue-gallery venue-slider mt-6" role="region" aria-roledescription="слайдер" aria-label="Галерея пространства">
      <ol ref={trackRef} id={trackId} className="venue-slider-track" tabIndex={0} aria-label="Кадры пространства" onKeyDown={onKeyDown}>
        {photos.map((photo, index) => (
          <li key={photo.src} className="venue-slide" aria-label={`Кадр ${index + 1} из ${photos.length}`}>
            <figure className="gallery-card overflow-hidden border border-edge-subtle bg-panel">
              <div className="venue-slide-image">
                <Image src={assetPath(photo.src)} alt={photo.alt} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, calc(100vw - 48px)" className="object-cover" />
              </div>
              <figcaption className="venue-slide-caption">{photo.label}</figcaption>
            </figure>
          </li>
        ))}
      </ol>
      {photos.length > 1 && (
        <div className="venue-slider-controls">
          <button type="button" className="venue-slider-button" aria-controls={trackId} aria-label="Назад — предыдущий кадр" disabled={navigation.index === 0} onClick={() => step(-1)}>Назад</button>
          <button type="button" className="venue-slider-button" aria-controls={trackId} aria-label="Дальше — следующий кадр" disabled={navigation.index === navigation.last} onClick={() => step(1)}>Дальше</button>
        </div>
      )}
    </div>
  );
}
