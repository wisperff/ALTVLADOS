'use client';

import { memo, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { createRugAudio, type RugAudio } from '@/lib/rugAudio';
import { createRugMotion } from '@/lib/rugMotion';
import { RagRugRunner, rugBandCenters } from './RagRugRunner';

const RugArtwork = memo(RagRugRunner);
const stickers = ['ПЕРЕГРУЗ', 'КОМБИК ДЫМИТ', 'СЛЭМ НА КОВРЕ', 'ТКАНЬ ПОШЛА В РАЗНОС'];
type SoundState = 'off' | 'starting' | 'on' | 'unavailable';
type PadPointer = PointerEvent<HTMLDivElement>;
type PadKeyboard = KeyboardEvent<HTMLDivElement>;
type Runtime = {
  down(event: PadPointer): void;
  move(event: PadPointer): void;
  end(event: PadPointer): void;
  key(event: PadKeyboard): void;
  sound(): void;
};
type Thread = { node: SVGGElement; flash: SVGElement | null; y: number; edge: 'left' | 'right'; index: number; offset: number; accent: number };
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const voiceName = (position: number) => position < .34 ? 'бочка и бас' : position < .72 ? 'снейр и рифф' : 'хэт и акцент';

/** One accessible pad; all per-frame SVG work stays outside React renders. */
export function RugInstrument() {
  const id = useId();
  const zoneRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLDivElement>(null);
  const runtime = useRef<Runtime | null>(null);
  const [selected, setSelected] = useState(Math.floor(rugBandCenters.length / 2));
  const [sound, setSound] = useState<SoundState>('off');
  const [sticker, setSticker] = useState('');

  useEffect(() => {
    const zone = zoneRef.current, pad = padRef.current;
    if (!zone || !pad) return;
    const bands = [...pad.querySelectorAll<SVGGElement>('[data-rug-band]')].sort((a, b) => Number(a.dataset.rugBand) - Number(b.dataset.rugBand));
    const flashes = bands.map(node => node.querySelector<SVGElement>('[data-rug-flash]'));
    const threads: Thread[] = [...pad.querySelectorAll<SVGGElement>('[data-rug-fringe]')].map(node => ({
      node, flash: node.querySelector<SVGElement>('[data-rug-flash]'), y: Number(node.dataset.rugY),
      edge: node.dataset.rugEdge === 'left' ? 'left' : 'right', index: 0, offset: 0, accent: 0,
    }));
    const edgeThreads = { left: threads.filter(thread => thread.edge === 'left'), right: threads.filter(thread => thread.edge === 'right') };
    for (const edge of [edgeThreads.left, edgeThreads.right]) edge.forEach((thread, index) => { thread.index = index; });
    const cloth = createRugMotion(rugBandCenters.length), left = createRugMotion(edgeThreads.left.length), right = createRugMotion(edgeThreads.right.length);
    const meter = zone.querySelector<HTMLElement>('.rug-vu');
    const meterBars = [...zone.querySelectorAll<HTMLElement>('.rug-vu i')];
    const painted = bands.map(() => ({ offset: 0, accent: 0 }));
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery.matches, disposed = false, visible = true;
    const observesVisibility = typeof IntersectionObserver === 'function';
    const lazyRect = !observesVisibility || typeof ResizeObserver !== 'function';
    let visibilityObserved = false, trackingScroll = false;
    let audio: RugAudio | null = null, wantsSound = false, soundReady = false, audioIntent = 0;
    let frame: number | null = null, previousFrame = 0, lastHit = -Infinity, lastAudioHit = -Infinity;
    let feedbackTimer: ReturnType<typeof setTimeout> | undefined, stickerTimer: ReturnType<typeof setTimeout> | undefined;
    let chosen = Math.floor(rugBandCenters.length / 2), overdriveUntil = 0, hits: number[] = [];
    let rect: DOMRect | null = null;
    let input: { id: number; down: boolean; kind: string; phase: 'pending' | 'active' | 'cancelled'; originX: number; originY: number; x: number; y: number; band: number; strikeAt: number } | null = null;

    function paintMeter(level: number) {
      if (meter) meter.dataset.active = String(level > .025);
      meterBars.forEach((bar, index) => { bar.style.transform = `scaleY(${Math.max(.12, clamp(level * (1.55 - index * .17)))})`; });
    }

    function paint() {
      cloth.bands.forEach((band, index) => {
        const saved = painted[index];
        if (Math.abs(saved.offset - band.offset) > .015 || band.offset === 0 && saved.offset !== 0) {
          bands[index]?.style.setProperty('transform', `translate3d(0,${band.offset.toFixed(2)}px,0)`);
          saved.offset = band.offset;
        }
        if (Math.abs(saved.accent - band.accent) > .02 || band.accent === 0 && saved.accent !== 0) {
          if (flashes[index]) flashes[index]!.style.opacity = String(band.accent * .5);
          saved.accent = band.accent;
        }
      });
      threads.forEach(thread => {
        const spring = (thread.edge === 'left' ? left : right).bands[thread.index];
        const edge = cloth.bands[thread.edge === 'left' ? 0 : cloth.bands.length - 1];
        const offset = clamp(spring.offset + edge.offset * .24, -10, 10);
        const accent = Math.max(spring.accent, edge.accent * .4);
        if (Math.abs(offset - thread.offset) > .015 || offset === 0 && thread.offset !== 0) {
          thread.node.style.transform = `translate3d(${(offset * (thread.edge === 'left' ? -1 : 1)).toFixed(2)}px,${(offset * .22).toFixed(2)}px,0)`;
          thread.offset = offset;
        }
        if (Math.abs(accent - thread.accent) > .02 || accent === 0 && thread.accent !== 0) {
          if (thread.flash) thread.flash.style.opacity = String(accent * .7);
          thread.accent = accent;
        }
      });
    }

    function animate(now: number) {
      frame = null;
      if (disposed || !visible || document.hidden || reduced) return;
      const dt = previousFrame ? Math.min((now - previousFrame) / 1000, 1 / 30) : 1 / 60;
      previousFrame = now;
      const clothMoving = cloth.step(dt), leftMoving = left.step(dt), rightMoving = right.step(dt);
      paint();
      const tail = soundReady && now - lastAudioHit < 420;
      const level = tail ? Math.max(audio?.sampleLevel() ?? 0, Math.exp(-(now - lastAudioHit) / 85) * .65) : 0;
      paintMeter(level);
      if (clothMoving || leftMoving || rightMoving || tail) frame = window.requestAnimationFrame(animate);
      else { previousFrame = 0; zone!.dataset.rugAwake = 'false'; }
    }

    function wake() {
      if (frame !== null || reduced || disposed || !visible || document.hidden) return;
      zone!.dataset.rugAwake = 'true';
      frame = window.requestAnimationFrame(animate);
    }

    function stopMotion() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null; previousFrame = 0;
      cloth.reset(); left.reset(); right.reset(); paint(); paintMeter(0);
      flashes.forEach(flash => { if (flash) flash.style.opacity = '0'; });
      clearTimeout(feedbackTimer);
      zone!.dataset.rugAwake = 'false';
    }

    function turnSoundOff() {
      wantsSound = false; soundReady = false; audioIntent++;
      audio?.disable(); paintMeter(0);
      if (!disposed) setSound('off');
    }

    function endInput() {
      const ending = input;
      input = null;
      if (ending?.down && ending.kind !== 'touch') {
        try { if (pad!.hasPointerCapture(ending.id)) pad!.releasePointerCapture(ending.id); } catch { /* A native pan may already own the pointer. */ }
      }
    }

    function halt() {
      endInput(); stopMotion(); turnSoundOff();
      clearTimeout(stickerTimer); overdriveUntil = 0; hits = [];
      if (!disposed) setSticker('');
    }

    function markBeat(now: number) {
      if (now < overdriveUntil) return;
      hits = hits.filter(time => now - time < 2000);
      hits.push(now);
      if (hits.length < 6) return;
      hits = []; overdriveUntil = now + 2500;
      setSticker(stickers[Math.floor(Math.random() * stickers.length)]);
      clearTimeout(stickerTimer);
      stickerTimer = setTimeout(() => { overdriveUntil = 0; if (!disposed) setSticker(''); }, 2500);
      if (!reduced) { cloth.wakeWave(); wake(); }
    }

    function strike(index: number, strength: number, direction: number, y = .5) {
      if (disposed || !visible || document.hidden) return;
      const now = window.performance.now();
      if (index !== chosen) { chosen = index; setSelected(index); }
      if (now - lastHit < 32) return;
      lastHit = now;
      markBeat(now);
      if (soundReady) {
        audio?.hit(rugBandCenters[index], index, strength, now < overdriveUntil);
        lastAudioHit = now;
      }
      if (reduced) {
        flashes.forEach((flash, i) => { if (flash) flash.style.opacity = i === index ? '.42' : '0'; });
        paintMeter(soundReady ? .6 : 0);
        clearTimeout(feedbackTimer);
        feedbackTimer = setTimeout(() => { flashes.forEach(flash => { if (flash) flash.style.opacity = '0'; }); paintMeter(0); }, 160);
        return;
      }
      cloth.strike(index, strength, direction);
      const position = rugBandCenters[index];
      if (position < .24 || position > .76) {
        const edge = position < .5 ? 'left' : 'right';
        const nearest = edgeThreads[edge].reduce<Thread | undefined>((best, thread) => !best || Math.abs(thread.y - y) < Math.abs(best.y - y) ? thread : best, undefined);
        if (nearest) (edge === 'left' ? left : right).strike(nearest.index, strength, direction);
      }
      wake();
    }

    function position(event: PadPointer) {
      if (!rect || lazyRect) rect = pad!.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return null;
      const band = rugBandCenters.reduce((best, center, index) => Math.abs(center - x) < Math.abs(rugBandCenters[best] - x) ? index : best, 0);
      return { x, y, band };
    }

    async function toggleSound() {
      if (wantsSound) { turnSoundOff(); return; }
      const intent = ++audioIntent;
      wantsSound = true; setSound('starting');
      audio ??= createRugAudio();
      const ready = await audio.enable();
      if (disposed || intent !== audioIntent || !wantsSound) return;
      soundReady = ready; wantsSound = ready;
      setSound(ready ? 'on' : 'unavailable');
    }

    runtime.current = {
      down(event) {
        if (event.pointerType === 'touch' && event.isPrimary === false && input?.kind === 'touch') input.phase = 'cancelled';
        if (!event.isPrimary || event.button !== 0 || input?.down) return;
        rect = pad!.getBoundingClientRect();
        const point = position(event);
        if (!point) return;
        const touch = event.pointerType === 'touch';
        input = { id: event.pointerId, down: true, kind: event.pointerType, phase: touch ? 'pending' : 'active', originX: event.clientX, originY: event.clientY, x: event.clientX, y: event.clientY, band: point.band, strikeAt: performance.now() };
        // A finger may be starting a native vertical pan; wait for its intent.
        if (touch) return;
        pad!.focus({ preventScroll: true });
        try { pad!.setPointerCapture(event.pointerId); } catch { /* Pointer cancellation remains safe without capture. */ }
        strike(point.band, 1, 1, point.y);
      },
      move(event) {
        if (!event.isPrimary || input?.down && input.id !== event.pointerId || !input?.down && (event.pointerType === 'touch' || event.buttons !== 0)) return;
        if (input?.kind === 'touch' && input.down) {
          if (input.phase === 'cancelled') return;
          if (input.phase === 'pending') {
            const dx = event.clientX - input.originX, dy = event.clientY - input.originY;
            if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { input.phase = 'cancelled'; return; }
            if (Math.abs(dx) <= 6 || Math.abs(dx) <= Math.abs(dy)) return;
            input.phase = 'active';
            const point = position(event);
            if (!point) return;
            pad!.focus({ preventScroll: true });
            strike(point.band, clamp(.45 + Math.abs(dx) / 35), Math.sign(dx), point.y);
            input.x = event.clientX; input.y = event.clientY; input.band = point.band; input.strikeAt = performance.now();
            return;
          }
        }
        const point = position(event);
        if (!point) return;
        const now = performance.now(), dx = event.clientX - (input?.x ?? event.clientX), dy = event.clientY - (input?.y ?? event.clientY);
        const distance = Math.hypot(dx, dy);
        const previousBand = input?.band;
        const shouldStrike = previousBand === undefined || point.band !== previousBand || distance > 10 && now - (input?.strikeAt ?? 0) > 65;
        const lastStrike = shouldStrike ? now : input?.strikeAt ?? now;
        if (shouldStrike) strike(point.band, clamp(.45 + distance / 35), Math.sign(dx || dy) || 1, point.y);
        input = { id: event.pointerId, down: input?.down ?? false, kind: event.pointerType, phase: 'active', originX: input?.originX ?? event.clientX, originY: input?.originY ?? event.clientY, x: event.clientX, y: event.clientY, band: point.band, strikeAt: lastStrike };
      },
      end(event) {
        if (!input || event.pointerId !== input.id) return;
        if (event.type === 'pointerup' && input.kind === 'touch' && input.phase === 'pending' &&
            Math.hypot(event.clientX - input.originX, event.clientY - input.originY) <= 6) {
          const point = position(event);
          if (point) { pad!.focus({ preventScroll: true }); strike(point.band, 1, 1, point.y); }
        }
        endInput();
      },
      key(event) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        const key = event.key;
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].includes(key)) return;
        event.preventDefault();
        const next = key === 'Home' ? 0 : key === 'End' ? rugBandCenters.length - 1 : clamp(chosen + (key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : key === 'ArrowRight' || key === 'ArrowUp' ? 1 : 0), 0, rugBandCenters.length - 1);
        strike(next, .85, next < chosen ? -1 : 1);
      },
      sound() { void toggleSound(); },
    };

    const dirtyRect = () => { if (!disposed) rect = null; };
    const syncScrollTracking = () => {
      const shouldTrack = !disposed && visibilityObserved && visible && !document.hidden;
      if (shouldTrack === trackingScroll) return;
      trackingScroll = shouldTrack;
      if (trackingScroll) window.addEventListener('scroll', dirtyRect, { passive: true });
      else window.removeEventListener('scroll', dirtyRect);
    };
    const motionChanged = () => { reduced = motionQuery.matches; stopMotion(); };
    const visibilityChanged = () => { dirtyRect(); if (document.hidden) halt(); syncScrollTracking(); };
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(dirtyRect) : null;
    resize?.observe(pad);
    const observer = observesVisibility ? new IntersectionObserver(entries => {
      if (disposed) return;
      visibilityObserved = true;
      visible = entries[0]?.isIntersecting ?? true;
      dirtyRect(); syncScrollTracking();
      if (!visible) halt();
    }) : null;
    observer?.observe(pad);
    window.addEventListener('blur', halt);
    document.addEventListener('visibilitychange', visibilityChanged);
    motionQuery.addEventListener('change', motionChanged);
    return () => {
      disposed = true; runtime.current = null; endInput(); stopMotion();
      clearTimeout(stickerTimer); audioIntent++; audio?.dispose(); audio = null;
      observer?.disconnect(); resize?.disconnect();
      window.removeEventListener('scroll', dirtyRect); window.removeEventListener('blur', halt);
      document.removeEventListener('visibilitychange', visibilityChanged); motionQuery.removeEventListener('change', motionChanged);
    };
  }, []);

  return (
    <div ref={zoneRef} className="footer-rug-zone" data-rug-zone data-overdrive={!!sticker} data-rug-audio={sound} data-rug-awake="false">
      <div className="rug-console">
        <p id={`${id}-hint`} className="rug-hint">Потяни или нажми</p>
        <div className="rug-audio-controls">
          <span className="rug-vu" aria-hidden="true" data-active="false">{[0, 1, 2, 3, 4].map(bar => <i key={bar} />)}</span>
          <button type="button" className="rug-sound-toggle" aria-pressed={sound === 'on' || sound === 'starting'} aria-busy={sound === 'starting'} aria-controls={`${id}-pad`} onClick={() => runtime.current?.sound()}>
            <span className="rug-pedal-led" aria-hidden="true" />ЗВУК КОВРА: {sound === 'on' ? 'ВКЛ' : sound === 'starting' ? '…' : 'ВЫКЛ'}
          </button>
        </div>
      </div>
      <div ref={padRef} id={`${id}-pad`} className="rug-surface footer-rug-art" data-rug-pad role="slider" tabIndex={0}
        aria-label="Тканый панк-инструмент" aria-describedby={`${id}-hint ${id}-keys`} aria-orientation="horizontal"
        aria-valuemin={1} aria-valuemax={rugBandCenters.length} aria-valuenow={selected + 1} aria-valuetext={`Полоса ${selected + 1}: ${voiceName(rugBandCenters[selected])}`}
        style={{ '--rug-position': rugBandCenters[selected] } as CSSProperties}
        onPointerDown={event => runtime.current?.down(event)} onPointerMove={event => runtime.current?.move(event)}
        onPointerUp={event => runtime.current?.end(event)} onPointerLeave={event => runtime.current?.end(event)} onPointerCancel={event => runtime.current?.end(event)}
        onLostPointerCapture={event => runtime.current?.end(event)} onKeyDown={event => runtime.current?.key(event)}>
        <RugArtwork className="footer-rug-runner" orientation="horizontal" interactive />
        <span className="rug-key-marker" aria-hidden="true" />
      </div>
      <p id={`${id}-keys`} className="sr-only">Стрелки выбирают полосу. Enter или пробел — удар. Звук включается отдельно.</p>
      <p className="rug-audio-status" role="status">{sound === 'unavailable' ? 'Браузер не включил звук. Попробуй ещё раз.' : ''}</p>
      <span className="rug-overdrive-sticker" role="status" aria-live="polite">{sticker}</span>
    </div>
  );
}
