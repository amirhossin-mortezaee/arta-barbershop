import type { MouseEvent } from 'react';
import { Heart, LockKeyhole, MapPin, MessageCircle, Phone, Send, Smartphone } from 'lucide-react';
import { ArtaLogo } from './Header';
import { navLinks, services, shop } from '../data/shop';
import { toPersianDigits } from '../lib/format';
import { getPlatform, openExternal } from '../lib/platform';

function InstagramIcon({ size = 18 }: { size?: number }) {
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

export interface FooterProps {
  onBook: () => void;
  onAdmin: () => void;
}

export default function Footer({ onBook, onAdmin }: FooterProps) {
  const isMiniApp = getPlatform().isMiniApp;
  const quickServices = services.slice(0, 4);

  const handleExternal = (event: MouseEvent<HTMLAnchorElement>, url: string) => {
    if (!isMiniApp) return;
    event.preventDefault();
    openExternal(url);
  };

  return (
    <footer className="site-footer" aria-labelledby="footer-about-title">
      <div className="stripe-accent site-footer__stripe" aria-hidden="true" />
      <div className="container">
        <div className="site-footer__top">
          <div className="site-footer__brand">
            <a
              href="#home"
              className="site-footer__logo"
              aria-label={`${shop.name} — بازگشت به بالای صفحه`}
            >
              <ArtaLogo />
            </a>
            <h2 id="footer-about-title" className="sr-only">
              دربارهٔ {shop.name}
            </h2>
            <p className="site-footer__about">
              از سال {toPersianDigits(shop.established)} توی سعادت‌آباد تهران، تیپ مردونه رو جدی
              می‌گیریم؛ با مشاورهٔ صادقانه، دستِ حرفه‌ای و احترام به وقتت. نوبتت رو آنلاین رزرو کن و
              سر وقت بیا.
            </p>
            <div className="site-footer__brand-actions">
              <button type="button" className="btn btn--primary site-footer__cta" onClick={onBook}>
                رزرو نوبت آنلاین
              </button>
              <ul className="site-footer__socials" aria-label="شبکه‌های اجتماعی آرایشگاه آرتا">
                <li>
                  <a
                    className="site-footer__social"
                    href={shop.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="اینستاگرام آرایشگاه آرتا"
                    title="اینستاگرام"
                    onClick={(event) => handleExternal(event, shop.instagram)}
                  >
                    <InstagramIcon size={18} />
                  </a>
                </li>
                <li>
                  <a
                    className="site-footer__social"
                    href={shop.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="تلگرام آرایشگاه آرتا"
                    title="تلگرام"
                    onClick={(event) => handleExternal(event, shop.telegram)}
                  >
                    <Send size={18} aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    className="site-footer__social"
                    href={shop.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="واتساپ آرایشگاه آرتا"
                    title="واتساپ"
                    onClick={(event) => handleExternal(event, shop.whatsapp)}
                  >
                    <MessageCircle size={18} aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    className="site-footer__social site-footer__social--bale"
                    href={shop.bale}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="پیام‌رسان بله — آرایشگاه آرتا"
                    title="بله"
                    onClick={(event) => handleExternal(event, shop.bale)}
                  >
                    بله
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <nav className="site-footer__col" aria-labelledby="footer-links-title">
            <h2 id="footer-links-title" className="site-footer__title">
              دسترسی سریع
            </h2>
            <ul className="site-footer__list">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <a className="site-footer__link" href={link.href}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="site-footer__col" aria-labelledby="footer-services-title">
            <h2 id="footer-services-title" className="site-footer__title">
              خدمات
            </h2>
            <ul className="site-footer__list">
              {quickServices.map((service) => (
                <li key={service.id}>
                  <a className="site-footer__link" href="#services">
                    {service.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer__col site-footer__col--contact" aria-labelledby="footer-contact-title">
            <h2 id="footer-contact-title" className="site-footer__title">
              تماس
            </h2>
            <ul className="site-footer__list site-footer__list--contact">
              <li>
                <a
                  className="site-footer__contact"
                  href={shop.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => handleExternal(event, shop.mapUrl)}
                >
                  <span className="site-footer__contact-icon" aria-hidden="true">
                    <MapPin size={16} />
                  </span>
                  <span>{shop.addressShort}</span>
                </a>
              </li>
              <li>
                <a className="site-footer__contact" href={`tel:${shop.phone}`}>
                  <span className="site-footer__contact-icon" aria-hidden="true">
                    <Phone size={16} />
                  </span>
                  <span dir="ltr">{shop.phoneDisplay}</span>
                </a>
              </li>
              <li>
                <a className="site-footer__contact" href={`tel:${shop.mobile}`}>
                  <span className="site-footer__contact-icon" aria-hidden="true">
                    <Smartphone size={16} />
                  </span>
                  <span dir="ltr">{shop.mobileDisplay}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p className="site-footer__copy">
            © {toPersianDigits(1405)} {shop.name}. همهٔ حقوق محفوظ است.
          </p>
          <div className="site-footer__meta">
            <button type="button" className="site-footer__admin" onClick={onAdmin}>
              <LockKeyhole size={14} aria-hidden="true" />
              ورود مدیر
            </button>
            <span className="site-footer__made">
              ساخته‌شده با
              <Heart size={13} fill="currentColor" aria-hidden="true" />
              در تهران
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
