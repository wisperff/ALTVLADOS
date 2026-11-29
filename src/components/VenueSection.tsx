import { site } from '@/data/site';
import { Reveal } from './Reveal';
import { SectionEyebrow } from './SectionEyebrow';
import { VenueFeatureCard } from './VenueFeatureCard';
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
          <VenueFeatureCard key={feature.title} feature={feature} lead={index === 0} delay={index * 60} />
        ))}
      </div>

      <VenueGallery photos={venue.gallery} />
      <p className="venue-gallery-note text-xs leading-relaxed text-detail">{venue.galleryNote}</p>
    </section>
  );
}

