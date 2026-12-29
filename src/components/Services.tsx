import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  Clock,
  CreditCard,
  Crown,
  Droplets,
  Palette,
  Scissors,
  Smile,
  Sparkles,
  Star,
} from 'lucide-react';
import { services } from '../data/shop';
import { formatDuration, formatPrice, toPersianDigits } from '../lib/format';

const SERVICE_ICONS: Record<string, LucideIcon> = {
  scissors: Scissors,
  sparkles: Sparkles,
  crown: Crown,
  smile: Smile,
  palette: Palette,
  droplets: Droplets,
};

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

export interface ServicesProps {
  onBook: (serviceId: string) => void;
}

export default function Services({ onBook }: ServicesProps) {
  return (
    <section id="services" className="section section--light services" aria-labelledby="services-title">
      <div className="services__bg" aria-hidden="true" />
      <div className="container services__container">
        <div className="section-head services__head reveal">
          <div className="section-head__text">
            <p className="eyebrow">خدمات ما</p>
            <h2 id="services-title" className="section-title">
              هر چی برای یه تیپ تازه لازم داری
            </h2>
            <p className="section-lead">
              از کوتاهی و فید تا اصلاح ریش، رنگ و مراقبت پوست؛ همه با مشاورهٔ قبلی، ابزار استریل و
              متریال حرفه‌ای. خدمتت رو انتخاب کن و نوبتت رو آنلاین ثبت کن.
            </p>
          </div>
          <div className="services__notes">
            <span className="chip chip--brass">
              <CreditCard size={15} aria-hidden="true" />
              پرداخت در محل
            </span>
            <span className="chip">
              <CalendarCheck size={15} aria-hidden="true" />
              نوبت آنلاین ۲۴ ساعته
            </span>
          </div>
        </div>

        <ul className="services__grid">
          {services.map((service, index) => {
            const Icon = SERVICE_ICONS[service.icon] ?? Scissors;
            const featured = service.popular;
            const number = toPersianDigits(String(index + 1).padStart(2, '0'));

            return (
              <li key={service.id} className="services__cell reveal" style={revealDelay(80 + (index % 3) * 90)}>
                <article className={`services__card${featured ? ' services__card--featured' : ''}`}>
                <span className="services__watermark font-display" lang="en" dir="ltr" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>

                <div className="services__top">
                  <span className="services__icon" aria-hidden="true">
                    <Icon size={24} strokeWidth={1.8} />
                  </span>
                  <div className="services__top-end">
                    {featured ? (
                      <span className="services__badge">
                        <Star size={13} fill="currentColor" aria-hidden="true" />
                        پیشنهاد آرتا
                      </span>
                    ) : null}
                    <span className="services__num" aria-hidden="true">
                      {number}
                    </span>
                  </div>
                </div>

                <div className="services__heading">
                  <p className="services__subtitle">{service.subtitle}</p>
                  <h3 className="services__title">{service.title}</h3>
                </div>

                <p className="services__desc">{service.description}</p>

                <ul className="services__includes" aria-label={`شامل ${service.title}`}>
                  {service.includes.map((item) => (
                    <li key={item}>
                      <span className="services__check" aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>

                <div className="services__foot">
                  <div className="services__meta">
                    <span className="services__duration">
                      <Clock size={15} aria-hidden="true" />
                      {formatDuration(service.duration)}
                    </span>
                    <span className="services__price">{formatPrice(service.price)}</span>
                  </div>
                  <button
                    type="button"
                    className={`btn btn--block services__book ${featured ? 'btn--primary' : 'btn--ghost-dark'}`}
                    onClick={() => onBook(service.id)}
                    aria-label={`رزرو ${service.title}`}
                  >
                    رزرو این خدمت
                    <ArrowLeft size={17} aria-hidden="true" />
                  </button>
                </div>
                </article>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
