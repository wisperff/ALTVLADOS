'use client';

import Image from 'next/image';
import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { assetPath } from '@/lib/assetPath';
import { lockBodyScroll } from '@/lib/scrollLock';
import type { VenuePhoto } from './VenueGallery';
import './venue-lightbox.css';

type VenueLightboxProps = {
  photos: readonly VenuePhoto[];
  initialIndex: number;
  opener: HTMLElement | null;
  onClose: () => void;
};

type Gesture = { id: number; x: number; y: number };
type BackdropGesture = Gesture & { surface: 'page' | 'letterbox' };
type SwipeGesture = Gesture & { started: number; vertical: boolean };

function outside(dialog: HTMLDialogElement, x: number, y: number) {
  const bounds = dialog.getBoundingClientRect();
  return x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom;
}

function outsidePhoto(media: HTMLDivElement | null, x: number, y: number) {
  const image = media?.querySelector('img');
  if (!media || !image?.naturalWidth || !image.naturalHeight) return false;
  const bounds = media.getBoundingClientRect();
  const scale = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
  if (scale <= 0) return false;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const left = bounds.left + (bounds.width - width) / 2;
  const top = bounds.top + (bounds.height - height) / 2;
  return x < left || x > left + width || y < top || y > top + height;
}

/** Native top-layer dialog; the shared lock also handles overlapping ticket dialogs. */
export function VenueLightbox({ photos, initialIndex, opener, onClose }: VenueLightboxProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<BackdropGesture | null>(null);
  const swipeRef = useRef<SwipeGesture | null>(null);
  const pointersRef = useRef(new Set<number>());
  const pinchedRef = useRef(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | undefined>(undefined);
  const [index, setIndex] = useState(() => Math.max(0, Math.min(initialIndex, photos.length - 1)));
  const current = Math.max(0, Math.min(index, photos.length - 1));

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const unlock = lockBodyScroll();
    const viewport = window.visualViewport;
    let frame = 0;
    let entranceFrame = 0;
    let secondEntranceFrame = 0;

    const syncViewport = () => {
      frame = 0;
      dialog.style.setProperty('--venue-lightbox-height', `${viewport?.height ?? window.innerHeight}px`);
      dialog.style.setProperty('--venue-lightbox-top', `${viewport?.offsetTop ?? 0}px`);
    };
    const queueViewport = () => {
      if (!frame) frame = window.requestAnimationFrame(syncViewport);
    };
    const clearGestures = () => {
      backdropRef.current = null;
      swipeRef.current = null;
      pointersRef.current.clear();
      pinchedRef.current = false;
    };

    syncViewport();
    if (!dialog.open) dialog.showModal();
    entranceFrame = window.requestAnimationFrame(() => {
      secondEntranceFrame = window.requestAnimationFrame(() => {
        if (!closingRef.current) dialog.dataset.state = 'open';
      });
    });
    viewport?.addEventListener('resize', queueViewport);
    viewport?.addEventListener('scroll', queueViewport);
    window.addEventListener('resize', queueViewport, { passive: true });
    window.addEventListener('blur', clearGestures);

    return () => {
      window.clearTimeout(closeTimerRef.current);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(entranceFrame);
      cancelAnimationFrame(secondEntranceFrame);
      viewport?.removeEventListener('resize', queueViewport);
      viewport?.removeEventListener('scroll', queueViewport);
      window.removeEventListener('resize', queueViewport);
      window.removeEventListener('blur', clearGestures);
      clearGestures();
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const otherDialogs = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).filter(item => item !== dialog);
      const focusedOtherDialog = active && otherDialogs.some(item => item.contains(active));
      // Thaw the saved page position before native close or an explicit focus restore.
      unlock();
      if (dialog.open) dialog.close();
      if (otherDialogs.length) {
        if (focusedOtherDialog && active?.isConnected && document.activeElement !== active) active.focus({ preventScroll: true });
      } else if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  function requestClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    backdropRef.current = null;
    swipeRef.current = null;
    const dialog = dialogRef.current;
    if (dialog) dialog.dataset.state = 'closing';
    closeTimerRef.current = window.setTimeout(onClose, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
  }

  function step(direction: number) {
    if (!closingRef.current) setIndex(previous => Math.max(0, Math.min(photos.length - 1, previous + direction)));
  }

  function onPointerDown(event: PointerEvent<HTMLDialogElement>) {
    if (closingRef.current || event.button !== 0) return;
    if (event.pointerType === 'mouse') pointersRef.current.clear();
    pointersRef.current.add(event.pointerId);
    backdropRef.current = null;
    swipeRef.current = null;
    if (pointersRef.current.size > 1 || event.isPrimary === false) {
      pinchedRef.current = true;
      swipeRef.current = null;
      return;
    }
    if (event.target === event.currentTarget && outside(event.currentTarget, event.clientX, event.clientY)) {
      backdropRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, surface: 'page' };
    }
    if (mediaRef.current?.contains(event.target as Node) && (window.visualViewport?.scale ?? 1) <= 1.01) {
      if (outsidePhoto(mediaRef.current, event.clientX, event.clientY)) backdropRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, surface: 'letterbox' };
      swipeRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, started: performance.now(), vertical: false };
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDialogElement>) {
    const backdrop = backdropRef.current;
    if (backdrop?.id === event.pointerId && Math.hypot(event.clientX - backdrop.x, event.clientY - backdrop.y) > 8) backdropRef.current = null;
    const swipe = swipeRef.current;
    if (swipe?.id === event.pointerId) {
      const dx = Math.abs(event.clientX - swipe.x);
      const dy = Math.abs(event.clientY - swipe.y);
      if (dy > 12 && dy > dx) swipe.vertical = true;
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDialogElement>) {
    const backdrop = backdropRef.current;
    const swipe = swipeRef.current;
    backdropRef.current = null;
    swipeRef.current = null;
    pointersRef.current.delete(event.pointerId);
    const pinched = pinchedRef.current;
    if (!pointersRef.current.size) pinchedRef.current = false;
    if (pinched || closingRef.current) return;
    const endedOnBackdrop = backdrop?.surface === 'page'
      ? event.target === event.currentTarget && outside(event.currentTarget, event.clientX, event.clientY)
      : mediaRef.current?.contains(event.target as Node) && outsidePhoto(mediaRef.current, event.clientX, event.clientY) && (window.visualViewport?.scale ?? 1) <= 1.01;
    if (backdrop?.id === event.pointerId && Math.hypot(event.clientX - backdrop.x, event.clientY - backdrop.y) <= 8 && endedOnBackdrop) {
      requestClose();
      return;
    }
    if (swipe?.id === event.pointerId && !swipe.vertical && (window.visualViewport?.scale ?? 1) <= 1.01) {
      const dx = event.clientX - swipe.x;
      const dy = event.clientY - swipe.y;
      const threshold = Math.max(36, Math.min(72, (mediaRef.current?.clientWidth ?? 360) * .12));
      if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.5 && performance.now() - swipe.started < 800) step(dx < 0 ? 1 : -1);
    }
  }

  if (!photos.length) return null;
  const photo = photos[current];

  return (
    <dialog
      ref={dialogRef}
      className="venue-lightbox"
      data-state="opening"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); requestClose(); }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={(event) => {
        backdropRef.current = null;
        swipeRef.current = null;
        pointersRef.current.delete(event.pointerId);
        if (!pointersRef.current.size) pinchedRef.current = false;
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          step(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <header className="venue-lightbox-header">
        <button type="button" className="venue-lightbox-close venue-lightbox-control" aria-label="Закрыть фото" title="Закрыть фото" onClick={requestClose}>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
        <h2 id={titleId} className="venue-lightbox-title">{photo.label}</h2>
        <span className="venue-lightbox-counter" aria-live="polite" aria-atomic="true">{String(current + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}</span>
      </header>
      <div ref={mediaRef} className="venue-lightbox-media">
        <Image key={photo.src} src={assetPath(photo.src)} alt={photo.alt} fill loading="eager" decoding="async" draggable={false} sizes="(min-width: 1200px) 1120px, 100vw" className="venue-lightbox-image" />
      </div>
      <footer className="venue-lightbox-footer">
        <p id={descriptionId} className="venue-lightbox-description">{photo.alt}</p>
        <div className="venue-lightbox-navigation" role="group" aria-label="Просмотр фотографий">
          <button type="button" className="venue-lightbox-control" aria-label="Предыдущее фото" title="Предыдущее фото" disabled={current === 0} onClick={() => step(-1)}>
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5m6-6-6 6 6 6" /></svg>
          </button>
          <button type="button" className="venue-lightbox-control" aria-label="Следующее фото" title="Следующее фото" disabled={current === photos.length - 1} onClick={() => step(1)}>
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          </button>
        </div>
      </footer>
    </dialog>
  );
}
