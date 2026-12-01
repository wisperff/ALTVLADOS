import { useId } from 'react';
import { EYE_VIEW_BOX, EyeGlyph } from './EyeGlyph';

type BrandMarkProps = {
  className?: string;
  decorative?: boolean;
};

/** Static, theme-aware version of the same hand-traced eye used by the hero. */
export function BrandMark({ className, decorative = true }: BrandMarkProps) {
  const id = useId();
  return (
    <svg
      className={className}
      viewBox={EYE_VIEW_BOX}
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Altzavod / Altfactory — глаз с лучами"}
      aria-hidden={decorative ? true : undefined}
      focusable="false"
    >
      <EyeGlyph id={id} ink="var(--page-bg, #09090b)" paper="var(--text-primary, #f4f4f5)" />
    </svg>
  );
}
