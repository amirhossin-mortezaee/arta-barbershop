import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { CalendarDays, Menu, Phone, X } from 'lucide-react';
import { navLinks } from '../data/shop';
import { useContent } from '../lib/content';
import { toPersianDigits } from '../lib/format';
import { getPlatform } from '../lib/platform';

export interface ArtaLogoProps {
  compact?: boolean;
}

/** Brand lockup: inline scissors monogram + Persian wordmark + tiny Latin label. */
export function ArtaLogo({ compact = false }: ArtaLogoProps) {
  const { shop } = useContent();
  return (
    <span className={`arta-logo${compact ? ' arta-logo--compact' : ''}`}>
      <span className="arta-logo__mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" focusable="false">
          <circle cx="24" cy="24" r="22.4" className="arta-logo__ring" />
          <circle cx="24" cy="24" r="18.2" className="arta-logo__ring arta-logo__ring--dashed" />
          <g className="arta-logo__scissors">
            <circle cx="15.6" cy="33.4" r="3.5" />
            <circle cx="32.4" cy="33.4" r="3.5" />
            <path d="M18.3 30.9 32.2 11.8" />
            <path d="M29.7 30.9 15.8 11.8" />
            <circle cx="24" cy="23.1" r="1.35" className="arta-logo__pivot" />
          </g>
        </svg>
      </span>
      <span className="arta-logo__text">
        <span className="arta-logo__name">{shop.name}</span>
        <span className="arta-logo__latin font-display" lang="en" dir="ltr">
          {shop.latinName}
        </span>
      </span>
    </span>
  );
}

export interface HeaderProps {
  onBook: () => void;
  onMyBookings: () => void;
}

export default function Header({ onBook, onMyBookings }: HeaderProps) {
  const { shop } = useContent();
  const platform = useMemo(() => getPlatform(), []);
  const isMiniApp = platform.isMiniApp;
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeId, setActiveId] = useState('home');
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const firstName = platform.user?.firstName?.trim();
  const greeting = firstName ? `سلام ${firstName}` : 'سلام';
  const solid = isMiniApp || scrolled || menuOpen;

  const closeDrawer = useCallback((restoreFocus = true) => {
    setMenuOpen(false);
    if (restoreFocus) {
      window.setTimeout(() => menuBtnRef.current?.focus(), 40);
    }
  }, []);

  /* Transparent over the hero until the page is scrolled a little. */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* Drawer: scroll lock, Escape, focus trap, initial focus. */
  useEffect(() => {
    if (!menuOpen) return undefined;
    document.body.classList.add('no-scroll');

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 90);

    return () => {
      document.body.classList.remove('no-scroll');
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [menuOpen, closeDrawer]);

  /* Close the drawer if the viewport grows into desktop layout. */
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(min-width: 1140px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  /* Lightweight scroll-spy for the desktop navigation. */
  useEffect(() => {
    if (isMiniApp || typeof IntersectionObserver === 'undefined') return undefined;
    const sections = navLinks
      .map((link) => document.getElementById(link.href.slice(1)))
      .filter((el): el is HTMLElement => Boolean(el));
    if (sections.length === 0) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        }
      },
      { rootMargin: '-42% 0px -52% 0px', threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [isMiniApp]);

  const handleDrawerNav = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    event.preventDefault();
    setMenuOpen(false);
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(href);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.history?.replaceState) window.history.replaceState(null, '', href);
    }, 90);
  };

  const headerClass = [
    'site-header',
    isMiniApp ? 'site-header--mini' : '',
    solid ? 'is-scrolled' : 'is-transparent',
  ]
    .filter(Boolean)
    .join(' ');

  if (isMiniApp) {
    return (
      <header className={headerClass}>
        <div className="container site-header__inner site-header__inner--mini">
          <a href="#home" className="site-header__brand" aria-label={`${shop.name} — بازگشت به بالای صفحه`}>
            <ArtaLogo compact />
          </a>
          <div className="site-header__mini-end">
            <span className="site-header__greeting">
              {greeting} <span aria-hidden="true">👋</span>
            </span>
            <button type="button" className="site-header__my site-header__my--mini" onClick={onMyBookings}>
              <CalendarDays size={17} aria-hidden="true" />
              <span className="site-header__my-label">نوبت‌های من</span>
            </button>
            <button type="button" className="btn btn--primary btn--sm site-header__cta" onClick={onBook}>
              رزرو نوبت
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className={headerClass}>
      <div className="container site-header__inner">
        <a href="#home" className="site-header__brand" aria-label={`${shop.name} — بازگشت به بالای صفحه`}>
          <ArtaLogo />
        </a>

        <nav className="site-header__nav" aria-label="ناوبری اصلی">
          <ul className="site-header__nav-list">
            {navLinks.map((link) => {
              const id = link.href.slice(1);
              const isActive = activeId === id;
              return (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className={`site-header__link${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'location' : undefined}
                  >
                    {link.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="site-header__actions">
          <a
            className="site-header__icon-btn site-header__call"
            href={`tel:${shop.phone}`}
            aria-label={`تماس با ${shop.name}: ${shop.phoneDisplay}`}
            title="تماس تلفنی"
          >
            <Phone size={18} aria-hidden="true" />
          </a>
          <button type="button" className="site-header__my" onClick={onMyBookings}>
            <CalendarDays size={17} aria-hidden="true" />
            <span>نوبت‌های من</span>
          </button>
          <button type="button" className="btn btn--primary site-header__cta" onClick={onBook}>
            رزرو نوبت
          </button>
          <button
            ref={menuBtnRef}
            type="button"
            className="site-header__menu-btn"
            aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'}
            aria-expanded={menuOpen}
            aria-controls="site-drawer"
            onClick={() => (menuOpen ? closeDrawer() : setMenuOpen(true))}
          >
            <Menu size={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div className="site-drawer" id="site-drawer">
          <button
            type="button"
            className="site-drawer__backdrop"
            aria-label="بستن منو"
            tabIndex={-1}
            onClick={() => closeDrawer()}
          />
          <div
            ref={panelRef}
            className="site-drawer__panel"
            role="dialog"
            aria-modal="true"
            aria-label="منوی سایت"
          >
            <div className="site-drawer__head">
              <span className="site-drawer__brand">
                <ArtaLogo compact />
              </span>
              <button
                ref={closeBtnRef}
                type="button"
                className="site-drawer__close"
                aria-label="بستن منو"
                onClick={() => closeDrawer()}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <nav className="site-drawer__nav" aria-label="ناوبری موبایل">
              <ul>
                {navLinks.map((link, index) => {
                  const id = link.href.slice(1);
                  return (
                    <li key={link.href} style={{ '--i': index } as CSSProperties}>
                      <a
                        href={link.href}
                        className={`site-drawer__link${activeId === id ? ' is-active' : ''}`}
                        onClick={(event) => handleDrawerNav(event, link.href)}
                      >
                        <span className="site-drawer__num" aria-hidden="true">
                          {toPersianDigits(String(index + 1).padStart(2, '0'))}
                        </span>
                        <span>{link.label}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="site-drawer__foot">
              <a className="site-drawer__phone" href={`tel:${shop.phone}`}>
                <span className="site-drawer__phone-icon" aria-hidden="true">
                  <Phone size={17} />
                </span>
                <span className="site-drawer__phone-text">
                  <small>تماس تلفنی</small>
                  <strong dir="ltr">{shop.phoneDisplay}</strong>
                </span>
              </a>
              <div className="site-drawer__cta-row">
                <button
                  type="button"
                  className="btn btn--ghost btn--block"
                  onClick={() => {
                    setMenuOpen(false);
                    onMyBookings();
                  }}
                >
                  <CalendarDays size={17} aria-hidden="true" />
                  نوبت‌های من
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  onClick={() => {
                    setMenuOpen(false);
                    onBook();
                  }}
                >
                  رزرو نوبت
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
