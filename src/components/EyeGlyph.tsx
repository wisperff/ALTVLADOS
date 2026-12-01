import type { Ref } from 'react';

export const EYE_VIEW_BOX = '0 0 584 491';
export const EYE_IRIS_CENTER = { x: 232, y: 275 } as const;
export const EYE_IRIS_RADIUS = 102;

// Hand-traced from the supplied mark, including its uneven, left-shifted iris.
export const EYE_APERTURE_PATH = 'M108 253C156 190 218 138 283 137C354 130 412 187 451 255C334 306 264 328 130 272Z';
const EYE_IRIS_CLIP_PATH = 'M116 252C162 194 221 144 283 143C351 137 405 191 442 252C332 299 263 321 134 268Z';

// Keep each ray explicit: the original silhouette is intentionally not radial.
export const EYE_RAY_PATHS = [
  'M80 37 101 18 222 145 197 157Z',
  'M196 57 223 47 258 137 230 146Z',
  'M260 90 288 90 289 134 258 135Z',
  'M309 104 335 114 319 141 296 136Z',
  'M356 124 381 146 366 159 342 145Z',
  'M410 155 426 177 407 190 385 173Z',
  'M448 189 461 214 433 226 415 201Z',
  'M440 226 518 224 518 253 453 255Z',
  'M454 259 468 266 458 289 425 278Z',
  'M405 278 427 290 411 315 377 292Z',
  'M364 293 389 313 369 338 335 300Z',
  'M322 304 343 348 315 358 296 306Z',
  'M266 309 294 308 296 374 267 375Z',
  'M234 307 261 309 211 423 183 413Z',
  'M190 293 221 304 102 431 81 412Z',
  'M150 274 177 286 87 329 74 303Z',
  'M80 212 131 207 110 237 83 242Z',
  'M91 135 177 170 152 188 81 160Z',
] as const;

type EyeGlyphProps = {
  id: string;
  pupilRef?: Ref<SVGGElement>;
  blinkClassName?: string;
  pupilClassName?: string;
  ink?: string;
  paper?: string;
};

/** Shared geometry only: the hero owns motion; header and footer remain static. */
export function EyeGlyph({
  id,
  pupilRef,
  blinkClassName,
  pupilClassName,
  ink = 'var(--page-bg, #09090b)',
  paper = 'var(--text-primary, #f4f4f5)',
}: EyeGlyphProps) {
  const clip = `${id}-iris-clip`;
  return (
    <>
      <defs>
        <clipPath id={clip} clipPathUnits="userSpaceOnUse">
          <path d={EYE_IRIS_CLIP_PATH} />
        </clipPath>
      </defs>
      <g fill={paper}>
        {EYE_RAY_PATHS.map((path, index) => <path key={index} d={path} />)}
      </g>
      <g className={blinkClassName}>
        <path d={EYE_APERTURE_PATH} fill={paper} />
        {/* The aperture stays fixed while every iris ring moves inside it. */}
        <g clipPath={`url(#${clip})`}>
          <g ref={pupilRef} className={pupilClassName}>
            <circle cx="233" cy="277" r={EYE_IRIS_RADIUS} fill="none" stroke={ink} strokeWidth="12" />
            <circle cx="232" cy="274" r="58" fill="none" stroke={ink} strokeWidth="7" />
            <circle cx={EYE_IRIS_CENTER.x} cy={EYE_IRIS_CENTER.y} r="31" fill={ink} />
            <circle cx={EYE_IRIS_CENTER.x} cy={EYE_IRIS_CENTER.y} r="20" fill={paper} />
            <circle cx="231" cy="275" r="11" fill={ink} />
          </g>
        </g>
        <path d={EYE_APERTURE_PATH} fill="none" stroke={ink} strokeWidth="9" strokeLinejoin="round" />
      </g>
    </>
  );
}
