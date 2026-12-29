import type { CSSProperties, SyntheticEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, CalendarCheck, MessageCircle, ShieldCheck } from 'lucide-react';
import { resolveImage, useContent, type WhyItem } from '../lib/content';
import { toPersianDigits } from '../lib/format';

const WHY_ICONS: Record<WhyItem['icon'], LucideIcon> = {
  calendar: CalendarCheck,
  message: MessageCircle,
  shield: ShieldCheck,
};

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function fadeBrokenImage(event: SyntheticEvent<HTMLImageElement>): void {
  event.currentTarget.classList.add('is-missing');
}

export default function About() {
  const { shop, whyUs, texts, images } = useContent();
  const titleLines = texts.aboutTitle.split('\n');
  return (
    <section id="about" className="section about" aria-labelledby="about-title">
      <div className="about__bg" aria-hidden="true" />
      <div className="container about__inner">
        <div className="about__content">
          <div className="reveal">
            <p className="eyebrow">{texts.aboutEyebrow}</p>
            <h2 id="about-title" className="section-title">
              {titleLines.map((line, index) => (
                <span key={index}>
                  {index > 0 && <br />}
                  {line}
                </span>
              ))}
            </h2>
            <p className="section-lead">{texts.aboutLead}</p>
            <p className="section-lead">{texts.aboutBody}</p>
          </div>

          <ul className="about__list reveal" style={revealDelay(160)} aria-label="دلایل انتخاب آرایشگاه آرتا">
            {whyUs.map((item, index) => {
              const Icon = WHY_ICONS[item.icon] ?? ShieldCheck;
              return (
                <li key={item.title} className="about__item">
                  <span className="about__item-icon" aria-hidden="true">
                    <Icon size={22} strokeWidth={1.8} />
                  </span>
                  <div className="about__item-body">
                    <h3 className="about__item-title">{item.title}</h3>
                    <p className="about__item-text">{item.text}</p>
                  </div>
                  <span className="about__item-num font-display" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="about__foot reveal" style={revealDelay(300)}>
            <div className="about__signature">
              <span className="about__signature-mark" aria-hidden="true">
                آ
              </span>
              <div className="about__signature-text">
                <strong className="about__signature-name">{texts.aboutSignatureName}</strong>
                <span className="about__signature-role">{texts.aboutSignatureRole}</span>
              </div>
            </div>
            <a href="#team" className="about__link">
              با تیم آرتا آشنا شو
              <span className="about__link-icon" aria-hidden="true">
                <ArrowLeft size={16} />
              </span>
            </a>
          </div>
        </div>

        <div className="about__media reveal reveal--left">
          <span className="about__offset" aria-hidden="true" />
          <figure className="about__frame">
            <img
              className="about__img"
              src={resolveImage(images.about)}
              alt="نمایی از فضای داخلی آرایشگاه آرتا با صندلی‌های کلاسیک و نورپردازی گرم"
              width={880}
              height={1040}
              loading="lazy"
              decoding="async"
              onError={fadeBrokenImage}
            />
            <span className="about__frame-shade" aria-hidden="true" />
          </figure>

          <div className="about__badge">
            <span className="about__badge-value">{texts.aboutBadgeValue}</span>
            <span className="about__badge-label">{texts.aboutBadgeLabel}</span>
            <span className="about__badge-sub">از سال {toPersianDigits(shop.established)} تا امروز</span>
          </div>

          <div className="about__strip stripe-accent" aria-hidden="true" />
          <span className="about__est font-display" lang="en" dir="ltr" aria-hidden="true">
            EST. {shop.established}
          </span>
        </div>
      </div>
    </section>
  );
}
