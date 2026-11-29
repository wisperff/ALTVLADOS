import { site } from '@/data/site';
import { Icon } from './Icon';
import { Reveal } from './Reveal';
import { SectionEyebrow } from './SectionEyebrow';

export function ContactsSection() {
  const contacts = site.contacts;
  const telegram = contacts.telegram;

  return (
    <section id="contacts" className="section-shell section-space" aria-labelledby="contacts-title">
      <Reveal className="contacts-surface glass-surface">
        <svg className="contacts-stencil" width="180" height="180" viewBox="0 0 180 180" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true" focusable="false">
          <path d="M16 156 94 20l70 136H16Z" />
          <path d="m38 156 63-111m-43 111 51-90m-29 90 37-66M25 146h130" />
          <path d="M24 24h18m-18 0v18m132 96v18h-18" />
        </svg>
        <SectionEyebrow label={contacts.eyebrow} />
        <div className="contacts-layout">
          <div className="contacts-copy min-w-0">
            <h2 id="contacts-title" className="section-title">{contacts.title}</h2>
            <p className="!mt-6 max-w-xl text-base leading-relaxed text-secondary">{telegram.description}</p>
            <p className="contacts-stamp" aria-hidden="true">ALTFACTORY // СВЯЗЬ</p>
          </div>

          <div className="telegram-surface">
            <div className="telegram-topline flex items-start justify-between gap-5">
              <svg viewBox="0 0 32 32" fill="none" className="telegram-mark h-9 w-9 text-accent-ink" aria-hidden="true" focusable="false">
                <path d="m4 15 23-9-5 21-8-7-5 3 1-7 13-7-13 10-6-4Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <svg className="telegram-edge" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" focusable="false">
                <path d="M4 27 27 4m-15 23 15-15m-7 15 7-7M3 3h8M3 3v8" />
              </svg>
            </div>
            <h3 className="telegram-heading !mt-6 min-w-0 text-xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-2xl">{telegram.title}</h3>
            {telegram.href ? (
              <a href={telegram.href} target="_blank" rel="noopener noreferrer" className="button button-primary telegram-cta">
                <span className="min-w-0 [overflow-wrap:anywhere]">{telegram.buttonLabel}</span><Icon name="arrowUpRight" />
              </a>
            ) : (
              <>
                <button type="button" disabled aria-describedby="telegram-pending" className="button button-primary telegram-cta disabled:!cursor-not-allowed disabled:!transform-none">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{telegram.buttonLabel}</span><Icon name="arrowUpRight" />
                </button>
                <p id="telegram-pending" className="!mt-3 text-xs leading-relaxed text-detail">{telegram.pendingLabel}</p>
              </>
            )}
            {contacts.other.some((contact) => contact.href) && (
              <div className="contact-chips">
                {contacts.other.map((contact) => contact.href ? (
                  <a key={contact.label} href={contact.href} target={contact.href.startsWith('https://') ? '_blank' : undefined} rel={contact.href.startsWith('https://') ? 'noopener noreferrer' : undefined} className="contact-chip min-w-0 max-w-full [overflow-wrap:anywhere]">
                    {contact.label}<Icon name="arrowUpRight" className="h-3 w-3 text-accent-ink" />
                  </a>
                ) : null)}
              </div>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

