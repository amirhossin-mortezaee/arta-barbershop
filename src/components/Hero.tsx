import type { CSSProperties, SyntheticEvent } from 'react';
import { ArrowLeft, CalendarCheck, Check, Images, Star } from 'lucide-react';
import { barbers, shop, stats, trustPoints } from '../data/shop';
import { asset } from '../lib/asset';
import { toPersianDigits } from '../lib/format';

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function fadeBrokenImage(event: SyntheticEvent<HTMLImageElement>): void {
  event.currentTarget.classList.add('is-missing');
}

export interface HeroProps {
  onBook: () => void;
}

const REVIEWS_COUNT = `${toPersianDigits(240)}+`;

export default function Hero({ onBook }: HeroProps) {
  return (
    <section id="home" className="hero" aria-labelledby="hero-title">
      <div className="hero__bg" aria-hidden="true">
        <span className="hero__glow hero__glow--one" />
        <span className="hero__glow hero__glow--two" />
        <span className="hero__grid" />
        <span className="hero__rings" />
        <span className="hero__watermark font-display" lang="en" dir="ltr">
          ARTA
        </span>
      </div>

      <div className="container hero__inner">
        <div className="hero__content">
          <p className="eyebrow hero__eyebrow reveal">
            آرایشگاه مردانهٔ آرتا
            <span className="hero__eyebrow-dot" aria-hidden="true" />
            سعادت‌آباد، تهران
          </p>

          <h1 id="hero-title" className="hero__title reveal" style={revealDelay(70)}>
            <span className="hero__title-line">تیپت رو</span>
            <span className="hero__title-line">
              <span className="hero__highlight">
                حرفه‌ای
                <svg
                  className="hero__highlight-stroke"
                  viewBox="0 0 220 14"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M3 10.5C46 4.5 132 2.5 217 7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>{' '}
              بساز.
            </span>
          </h1>

          <p className="hero__lead reveal" style={revealDelay(140)}>
            رزرو آنلاین نوبت، مشاورهٔ تخصصی قبل از شروع کار و بدون معطلی سر صندلی؛ توی آرتا تیپت رو
            دقیقاً همونی می‌کنیم که لایقشی.
          </p>

          <div className="hero__actions reveal" style={revealDelay(200)}>
            <button type="button" className="btn btn--primary btn--lg hero__cta" onClick={onBook}>
              <CalendarCheck size={19} aria-hidden="true" />
              رزرو نوبت
            </button>
            <a className="btn btn--ghost btn--lg" href="#gallery">
              <Images size={18} aria-hidden="true" />
              دیدن نمونه‌کارها
              <ArrowLeft size={17} aria-hidden="true" />
            </a>
          </div>

          <div className="hero__trust reveal" style={revealDelay(260)}>
            <div className="hero__avatars" aria-hidden="true">
              {barbers.map((barber) => (
                <span key={barber.id} className="hero__avatar">
                  <img
                    src={barber.avatar}
                    alt=""
                    width={38}
                    height={38}
                    loading="lazy"
                    decoding="async"
                    onError={fadeBrokenImage}
                  />
                </span>
              ))}
              <span className="hero__avatar hero__avatar--more">{REVIEWS_COUNT}</span>
            </div>
            <div className="hero__trust-text">
              <span className="hero__stars" role="img" aria-label="امتیاز ۴٫۹ از ۵">
                {[0, 1, 2, 3, 4].map((index) => (
                  <Star key={index} size={15} aria-hidden="true" />
                ))}
              </span>
              <span className="hero__trust-line">
                <strong>۴٫۹ از ۵</strong>
                <span aria-hidden="true">·</span>
                <span>{REVIEWS_COUNT} نظر ثبت‌شده</span>
              </span>
            </div>
          </div>

          <ul className="hero__points" aria-label="مزیت‌های رزرو در آرتا">
            {trustPoints.map((point, index) => (
              <li key={point} className="chip hero__point reveal" style={revealDelay(320 + index * 70)}>
                <Check size={14} aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="hero__visual reveal reveal--zoom" style={revealDelay(160)}>
          <div className="hero__visual-inner">
            <span className="hero__ring" aria-hidden="true" />
            <figure className="hero__frame">
              <img
                className="hero__img"
                src={asset('/images/hero.jpg')}
                alt="آرایشگر آرتا در حال کوتاهی موی مشتری در فضای گرم و مدرن آرایشگاه"
                width={900}
                height={1120}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                onError={fadeBrokenImage}
              />
              <span className="hero__frame-shade" aria-hidden="true" />
            </figure>

            <span className="hero__est font-display" lang="en" dir="ltr" aria-hidden="true">
              EST. {shop.established}
            </span>

            <div className="hero__card hero__card--rating">
              <div className="hero__card-stars" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((index) => (
                  <Star key={index} size={13} aria-hidden="true" />
                ))}
              </div>
              <p className="hero__card-value">
                ۴٫۹ <span>از ۵</span>
              </p>
              <p className="hero__card-label">رضایت مشتری‌ها</p>
            </div>

            <div className="hero__card hero__card--slot">
              <span className="hero__card-icon" aria-hidden="true">
                <CalendarCheck size={20} />
              </span>
              <span className="hero__card-copy">
                <strong>نوبت آنلاین ۲۴ ساعته</strong>
                <small>بدون معطلی، سر وقت</small>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="hero__stats-wrap">
        <div className="container">
          <dl className="hero__stats reveal" style={revealDelay(120)}>
            {stats.map((item) => (
              <div key={item.label} className="hero__stat">
                <dt className="hero__stat-label">{item.label}</dt>
                <dd className="hero__stat-value">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
