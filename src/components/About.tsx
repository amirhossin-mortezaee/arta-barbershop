import type { CSSProperties, SyntheticEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, CalendarCheck, MessageCircle, ShieldCheck } from 'lucide-react';
import { shop, whyUs } from '../data/shop';
import type { WhyUsItem } from '../data/shop';
import { asset } from '../lib/asset';
import { toPersianDigits } from '../lib/format';

const WHY_ICONS: Record<WhyUsItem['icon'], LucideIcon> = {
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
  return (
    <section id="about" className="section about" aria-labelledby="about-title">
      <div className="about__bg" aria-hidden="true" />
      <div className="container about__inner">
        <div className="about__content">
          <div className="reveal">
            <p className="eyebrow">چرا آرتا؟</p>
            <h2 id="about-title" className="section-title">
              فقط یه کوتاهی مو نیست؛
              <br />
              یه تجربه‌ست.
            </h2>
            <p className="section-lead">
              از سال {toPersianDigits(shop.established)} توی سعادت‌آباد کنار هم‌محلی‌هامون بودیم و
              یاد گرفتیم چیزی که مشتری دنبالشه، فقط کوتاهی مو نیست؛ حس خوبِ بیرون اومدن از صندلیه.
            </p>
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
                <strong className="about__signature-name">آرمان راد</strong>
                <span className="about__signature-role">بنیان‌گذار آرتا</span>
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
              src={asset('/images/shop.jpg')}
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
            <span className="about__badge-value">۱۲+</span>
            <span className="about__badge-label">سال تجربه</span>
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
