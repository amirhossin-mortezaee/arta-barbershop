import { useMemo } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import {
  Clock,
  CreditCard,
  MapPin,
  Navigation,
  ParkingCircle,
  Phone,
  Scissors,
  Smartphone,
  TrainFront,
} from 'lucide-react';
import { openingHours, shop } from '../data/shop';
import { formatTime, getDayOfWeek, getTehranNow, toPersianDigits } from '../lib/format';
import { haptic, openExternal } from '../lib/platform';

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function InstagramIcon({ size = 19 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.4" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.05" fill="currentColor" stroke="none" />
    </svg>
  );
}

function WhatsAppIcon({ size = 19 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.6A8.4 8.4 0 1 1 20.5 11.6Z" />
      <path d="M8.9 8.2c.3-.1.6 0 .8.4l.7 1.5c.1.3.1.6-.1.8l-.6.7c-.2.2-.2.4-.1.7.5 1 1.4 1.9 2.5 2.4.3.1.5.1.7-.1l.7-.7c.2-.2.5-.3.8-.2l1.6.6c.3.1.5.4.4.8-.1 1-.9 1.8-2 1.9-1 .1-2.5-.4-3.8-1.5-1.3-1.1-2.2-2.5-2.3-3.6-.1-1 .4-1.9 1.2-2.3Z" />
    </svg>
  );
}

export default function Location() {
  const todayDow = useMemo(() => getDayOfWeek(getTehranNow().date), []);
  const todayHours = openingHours.find((item) => item.day === todayDow);

  const handleExternal = (event: MouseEvent<HTMLAnchorElement>, url: string) => {
    event.preventDefault();
    haptic('light');
    openExternal(url);
  };

  const handleDirections = () => {
    haptic('light');
    openExternal(shop.mapUrl);
  };

  return (
    <section id="contact" className="section location" aria-labelledby="location-title">
      <div className="location__bg" aria-hidden="true" />
      <div className="container location__inner">
        <div className="location__info">
          <div className="reveal">
            <p className="eyebrow">کجاییم؟</p>
            <h2 id="location-title" className="section-title">
              سر بزن یا نوبتت رو رزرو کن
            </h2>
            <p className="section-lead">
              توی قلب سعادت‌آباد، جایی که راحت پیداش می‌کنی. آدرس رو یه بار ذخیره کن و سر وقت بیا؛
              بقیه‌ش با ما.
            </p>
          </div>

          <div className="location__block reveal" style={revealDelay(100)}>
            <span className="location__block-icon" aria-hidden="true">
              <MapPin size={20} />
            </span>
            <div className="location__block-body">
              <p className="location__block-label">آدرس آرایشگاه</p>
              <address className="location__address">{shop.address}</address>
            </div>
          </div>

          <div className="location__contacts reveal" style={revealDelay(160)}>
            <a className="location__contact" href={`tel:${shop.phone}`}>
              <span className="location__contact-icon" aria-hidden="true">
                <Phone size={18} />
              </span>
              <span className="location__contact-text">
                <small>تلفن ثابت</small>
                <strong dir="ltr">{shop.phoneDisplay}</strong>
              </span>
            </a>
            <a className="location__contact" href={`tel:${shop.mobile}`}>
              <span className="location__contact-icon" aria-hidden="true">
                <Smartphone size={18} />
              </span>
              <span className="location__contact-text">
                <small>موبایل / واتساپ</small>
                <strong dir="ltr">{shop.mobileDisplay}</strong>
              </span>
            </a>
          </div>

          <div className="location__hours reveal" style={revealDelay(220)}>
            <div className="location__hours-head">
              <h3 className="location__hours-title">
                <Clock size={17} aria-hidden="true" />
                ساعات کاری
              </h3>
              {todayHours ? (
                <span className="location__today-chip">
                  امروز {todayHours.label} · {formatTime(todayHours.open)} تا {formatTime(todayHours.close)}
                </span>
              ) : null}
            </div>
            <ul className="location__hours-list">
              {openingHours.map((item) => {
                const isToday = item.day === todayDow;
                return (
                  <li
                    key={item.day}
                    className={`location__hours-row${isToday ? ' is-today' : ''}`}
                    aria-current={isToday ? 'date' : undefined}
                  >
                    <span className="location__day">
                      {item.label}
                      {isToday ? <span className="location__today-tag">امروز</span> : null}
                    </span>
                    <span className="location__time" dir="ltr">
                      {formatTime(item.open)} <span aria-hidden="true">–</span>
                      <span className="sr-only"> تا </span>
                      {formatTime(item.close)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <ul className="location__chips reveal" style={revealDelay(280)} aria-label="امکانات و دسترسی‌ها">
            <li className="chip">
              <ParkingCircle size={15} aria-hidden="true" />
              پارکینگ رایگان
            </li>
            <li className="chip">
              <TrainFront size={15} aria-hidden="true" />
              نزدیک مترو
            </li>
            <li className="chip">
              <CreditCard size={15} aria-hidden="true" />
              پرداخت با کارت
            </li>
          </ul>

          <div className="location__actions reveal" style={revealDelay(330)}>
            <button type="button" className="btn btn--primary btn--lg" onClick={handleDirections}>
              <Navigation size={18} aria-hidden="true" />
              مسیریابی
            </button>
            <a className="btn btn--ghost btn--lg" href={`tel:${shop.phone}`}>
              <Phone size={18} aria-hidden="true" />
              تماس
            </a>
            <a
              className="location__social"
              href={shop.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="گفت‌وگو در واتساپ با آرایشگاه آرتا"
              title="واتساپ"
              onClick={(event) => handleExternal(event, shop.whatsapp)}
            >
              <WhatsAppIcon size={20} />
            </a>
            <a
              className="location__social"
              href={shop.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="صفحهٔ اینستاگرام آرایشگاه آرتا"
              title="اینستاگرام"
              onClick={(event) => handleExternal(event, shop.instagram)}
            >
              <InstagramIcon size={20} />
            </a>
          </div>
        </div>

        <div className="location__map-col reveal reveal--left" style={revealDelay(140)}>
          <figure className="location__map">
            <div className="location__map-canvas" aria-hidden="true">
              <svg
                className="location__map-svg"
                viewBox="0 0 640 700"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <linearGradient id="arta-map-bg" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#1b1611" />
                    <stop offset="1" stopColor="#0e0c09" />
                  </linearGradient>
                  <radialGradient id="arta-map-glow" cx="50%" cy="46%" r="55%">
                    <stop offset="0" stopColor="#d6a35c" stopOpacity="0.2" />
                    <stop offset="1" stopColor="#d6a35c" stopOpacity="0" />
                  </radialGradient>
                </defs>

                <rect width="640" height="700" fill="url(#arta-map-bg)" />

                {/* city blocks */}
                <g fill="#17130e" stroke="rgba(245,240,230,0.05)" strokeWidth="1">
                  <rect x="28" y="34" width="150" height="118" rx="10" />
                  <rect x="212" y="26" width="176" height="96" rx="10" />
                  <rect x="422" y="44" width="186" height="128" rx="10" />
                  <rect x="40" y="196" width="120" height="140" rx="10" />
                  <rect x="196" y="158" width="150" height="110" rx="10" />
                  <rect x="384" y="214" width="112" height="120" rx="10" />
                  <rect x="530" y="206" width="86" height="146" rx="10" />
                  <rect x="30" y="382" width="142" height="130" rx="10" />
                  <rect x="206" y="318" width="148" height="122" rx="10" />
                  <rect x="392" y="372" width="200" height="118" rx="10" />
                  <rect x="206" y="478" width="132" height="180" rx="10" />
                  <rect x="376" y="528" width="226" height="120" rx="10" />
                  <rect x="34" y="554" width="136" height="104" rx="10" />
                </g>

                {/* park */}
                <path
                  d="M438 232c34-18 74-8 86 20s-8 62-44 70-68-12-72-40 4-38 30-50Z"
                  fill="rgba(141,156,125,0.16)"
                  stroke="rgba(141,156,125,0.32)"
                  strokeWidth="1"
                />

                {/* minor streets */}
                <g fill="none" stroke="rgba(245,240,230,0.09)" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M0 168h640" />
                  <path d="M0 362h640" />
                  <path d="M0 512h640" />
                  <path d="M190 0v700" />
                  <path d="M506 0v700" />
                  <path d="M300 520l70 180" />
                  <path d="M0 606l190-54" />
                </g>

                {/* main boulevards */}
                <g fill="none" strokeLinecap="round">
                  <path d="M-20 660C120 560 236 470 330 356 404 264 486 150 660 70" stroke="#2f271d" strokeWidth="30" />
                  <path d="M-20 660C120 560 236 470 330 356 404 264 486 150 660 70" stroke="rgba(214,163,92,0.28)" strokeWidth="1.4" strokeDasharray="14 12" />
                  <path d="M344 720C336 560 322 420 300 280 282 170 256 80 232 -20" stroke="#2a2219" strokeWidth="22" />
                  <path d="M344 720C336 560 322 420 300 280 282 170 256 80 232 -20" stroke="rgba(245,240,230,0.14)" strokeWidth="1.2" strokeDasharray="10 10" />
                  <path d="M-20 300C120 318 250 300 400 242 500 204 580 196 660 180" stroke="#261f17" strokeWidth="16" />
                </g>

                <rect width="640" height="700" fill="url(#arta-map-glow)" />
              </svg>

              <span className="location__map-veil" />
              <span className="location__map-street location__map-street--a">بلوار دریا</span>
              <span className="location__map-street location__map-street--b">خیابان مطهری</span>
              <span className="location__map-street location__map-street--c">سعادت‌آباد</span>

              <span className="location__pin">
                <span className="location__pin-pulse" />
                <span className="location__pin-pulse location__pin-pulse--delay" />
                <span className="location__pin-body">
                  <Scissors size={20} aria-hidden="true" />
                </span>
                <span className="location__pin-tip" />
              </span>
            </div>

            <div className="location__map-label">
              <span className="location__map-label-icon" aria-hidden="true">
                <MapPin size={17} />
              </span>
              <span className="location__map-label-text">
                <strong>{shop.name}</strong>
                <small>{shop.addressShort}</small>
              </span>
            </div>

            <span className="location__coords font-display" lang="en" dir="ltr" aria-hidden="true">
              {shop.coordinates.lat.toFixed(4)}° N · {shop.coordinates.lng.toFixed(4)}° E
            </span>

            <button type="button" className="btn btn--primary btn--sm location__map-btn" onClick={handleDirections}>
              <Navigation size={16} aria-hidden="true" />
              مسیریابی در نقشه
            </button>

            <figcaption className="sr-only">
              نقشهٔ شماتیک موقعیت {shop.name} در {shop.addressShort}؛ مختصات{' '}
              {toPersianDigits(shop.coordinates.lat)} درجهٔ شمالی و{' '}
              {toPersianDigits(shop.coordinates.lng)} درجهٔ شرقی.
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
