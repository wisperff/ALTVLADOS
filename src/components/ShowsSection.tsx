'use client';

import { site } from '@/data/site';
import { Icon } from './Icon';
import { Reveal } from './Reveal';
import { SectionEyebrow } from './SectionEyebrow';
import { useTickets } from './TicketProvider';
import './show-ticket.css';

const teasers = ['ЛАЙНАП В РАБОТЕ', 'СПЕЦГОСТИ', 'АНОНС ГОТОВИТСЯ'];

export function ShowsSection() {
  const { openTickets } = useTickets();
  const content = site.showsSection;
  const telegram = site.contacts.telegram;
  const placeholder = content.mode === 'placeholder' || site.shows.length === 0;
  return <section id="shows" className="section-shell section-space" aria-labelledby="shows-title">
    <Reveal><SectionEyebrow label={content.eyebrow} /><div className="section-heading"><h2 id="shows-title" className="section-title">{content.title}<span className="accent"> /</span></h2><span className="status-label punk-sticker"><span className="status-dot" />{placeholder ? content.status : content.mode === 'demo' ? content.demoLabel : content.liveLabel}</span></div></Reveal>
    {placeholder ? <Reveal><div className="show-placeholder glass-surface">
      <div className="show-visual" aria-hidden="true">
        <div className="show-ticket-wrap">
          <div className="show-ticket">
            <div className="show-ticket-main">
              <span className="show-ticket-series">{site.alias} / AZ—AF</span>
              <strong className="show-ticket-wordmark">{site.hero.title.slice(0, 3)}<br />{site.hero.title.slice(3)}</strong>
              <span className="show-ticket-stamp">СКОРО</span>
              <span className="show-ticket-print">PRINT / AZ-001</span>
            </div>
            <div className="show-ticket-stub">
              <span className="show-ticket-stub-mark">{site.alias}</span>
              <svg className="show-ticket-stripes" viewBox="0 0 24 40" fill="none" focusable="false">
                <path d="m0 14 8-14h8L8 14Zm0 13 8-14h8L8 27Zm0 13 8-14h8L8 40Z" fill="currentColor" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className="show-placeholder-copy"><p className="eyebrow accent">{content.emptyLabel}</p><h3>{content.emptyTitle}</h3><p className="text-muted">{content.emptyDescription}</p>
        <ul className="show-teasers">
          {teasers.map(label => <li className="show-teaser" key={label}>
            <span className="show-teaser-date" aria-hidden="true">—.—</span>
            <span className="show-teaser-slash" aria-hidden="true">/</span>
            <span className="show-teaser-label">{label}</span>
          </li>)}
        </ul>
        <a className="button button-primary mt-7" href={telegram.href || '#contacts'} target={telegram.href ? '_blank' : undefined} rel={telegram.href ? 'noopener noreferrer' : undefined}>{telegram.href ? telegram.buttonLabel : content.telegramLabel}<Icon name="arrowUpRight" /></a>
      </div>
    </div></Reveal> : <div>
      {content.mode === 'demo' && <p className="demo-notice">{content.demoNote}</p>}
      <div className="shows-list">{site.shows.map((show, index) => <Reveal key={show.id} delay={index * 65}><article className="show-row tonal-card"><time className="show-date" dateTime={show.dateTime}><strong>{show.day}</strong><span>{show.month}</span></time><div className="show-info"><div className="show-meta"><span className="pill-tag">{show.tag}</span><span className="pill-tag">{show.time}</span><span className="pill-tag punk-tag">{show.age}</span></div><h3>{show.title}</h3></div><span className="show-price">{show.price}</span><button className="button button-primary" onClick={() => openTickets(show)}>{content.buyLabel}<Icon name="arrowUpRight" /></button></article></Reveal>)}</div>
    </div>}
  </section>;
}

