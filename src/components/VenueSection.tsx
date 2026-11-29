import { site } from '@/data/site';
import { Icon } from './Icon';
import { Reveal } from './Reveal';
import { SectionEyebrow } from './SectionEyebrow';
import { VenueGallery } from './VenueGallery';

export function VenueSection() {
  const venue = site.venue;
  return (
    <section id="venue" className="section-shell" aria-labelledby="venue-title">
      <Reveal className="venue-intro glass-surface">
        <SectionEyebrow label={venue.eyebrow} />
        <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
          <h2 id="venue-title" className="section-title whitespace-pre-line">{venue.title}</h2>
          <div className="max-w-xl lg:pb-2">
            <p className="text-base leading-relaxed text-copy sm:text-lg">{venue.description}</p>
            <p className="mt-5 border-l border-accent-edge pl-4 text-xs leading-relaxed text-detail">{venue.placeholderNote}</p>
          </div>
        </div>
      </Reveal>

      <div className="venue-features mt-6 grid gap-4">
        {venue.features.map((feature, index) => (
          <Reveal key={feature.title} delay={index * 60} className={`tonal-card venue-feature group flex h-full min-w-0 flex-col${index === 0 ? ' venue-feature-lead' : ''}`}>
            <div className="venue-feature-meta flex items-center justify-between">
              <Icon name={feature.icon} className="venue-feature-icon h-7 w-7 text-accent-ink transition-transform duration-300 group-hover:-translate-y-1" />
              <span className="venue-feature-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            </div>
            <div className="venue-feature-body">
              <h3 className="venue-feature-title mt-10 text-lg font-semibold tracking-tight">{feature.title}</h3>
              <p className="venue-feature-copy mt-3 text-sm leading-relaxed text-detail">{feature.description}</p>
            </div>
            <svg className="venue-feature-corner" width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true" focusable="false">
              <path d="M4 24 24 4v20H4Z" />
              <path d="m12 24 12-12m-6 12 6-6" />
            </svg>
          </Reveal>
        ))}
      </div>

      <VenueGallery photos={venue.gallery} />
      <p className="venue-gallery-note text-xs leading-relaxed text-detail">{venue.galleryNote}</p>
    </section>
  );
}

