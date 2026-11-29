import Image from 'next/image';
import { site } from '@/data/site';
import { assetPath } from '@/lib/assetPath';
import { Icon } from './Icon';
import { AmbientStage } from './AmbientStage';
import { HeroArtwork } from './HeroArtwork';
import { Marquee } from './Marquee';
import './ambient.css';

export function HeroSection() {
  const telegram = site.contacts.telegram;
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="section-shell hero-shell">
        <div className="hero-meta"><span className="eyebrow"><span className="status-dot" />{site.hero.eyebrow}</span></div>
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="hero-alias">{site.alias}<span aria-hidden="true"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" focusable="false"><path d="M10 2v16M2 10h16M4.35 4.35l11.3 11.3M4.35 15.65l11.3-11.3" /></svg></span></p>
            <p className="hero-channel-mark" aria-hidden="true" title="Графический маркер звукового канала">CH-01 <span>{'// LIVE'}</span></p>
            <h1 id="hero-title" className="hero-title">{site.hero.title.slice(0, 3)}<br />{site.hero.title.slice(3)}</h1>
            <p className="hero-tagline">{site.hero.tagline}</p>
            <p className="hero-description">{site.hero.description}</p>
            <div className="hero-buttons">
              <a href="#shows" className="button button-primary">{site.hero.primary}<Icon name="arrowUpRight" /></a>
              <a href={telegram.href || '#contacts'} target={telegram.href ? '_blank' : undefined} rel={telegram.href ? 'noopener noreferrer' : undefined} className="button button-ghost hero-route">{site.hero.secondary}<Icon name="arrowUpRight" /></a>
            </div>
          </div>
          <AmbientStage>
            <div className="hero-photo-layer" aria-hidden="true">
              <Image
                src={assetPath('/images/venue/stage.webp')}
                alt=""
                fill
                sizes="(max-width: 1023px) 100vw, 52vw"
                className="hero-stage-photo"
                preload
              />
            </div>
            <div className="hero-symbol-layer"><HeroArtwork label={site.hero.visualAlt} /></div>
            <div className="art-label"><span className="art-label-dot" /><span>{site.hero.visualLabel}</span><Icon name="arrowDown" /></div>
          </AmbientStage>
        </div>
        <div className="hero-bottom"><a className="hero-scroll" href="#shows">{site.hero.scroll}<Icon name="arrowDown" /></a></div>
      </div>
      <Marquee>
        <div className="ticker-motion">
          {[0, 1].map(track => (
            <div className="ticker-track" key={track}>
              {site.hero.ticker.map((item, index) => (
                <span className={`ticker-item${index % 2 ? ' ticker-item--outline' : ''}`} key={item}>
                  <span className="ticker-word">{item}</span>
                  <svg className="ticker-star" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
                    <path d="M10 2v16M2 10h16M4.35 4.35l11.3 11.3M4.35 15.65l11.3-11.3" />
                  </svg>
                </span>
              ))}
            </div>
          ))}
        </div>
      </Marquee>
    </section>
  );
}

