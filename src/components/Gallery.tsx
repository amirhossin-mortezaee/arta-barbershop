import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  SyntheticEvent,
} from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Scissors, X, ZoomIn } from 'lucide-react';
import { GALLERY_CATEGORIES, resolveImage, useContent } from '../lib/content';
import { toPersianDigits } from '../lib/format';
import { hideBackButton, showBackButton } from '../lib/platform';

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function fadeBrokenImage(event: SyntheticEvent<HTMLImageElement>): void {
  event.currentTarget.classList.add('is-missing');
}

function padTwo(value: number): string {
  return toPersianDigits(String(value).padStart(2, '0'));
}

export default function Gallery() {
  const { gallery: galleryItems, texts } = useContent();
  const galleryCategories = GALLERY_CATEGORIES;
  const [category, setCategory] = useState('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(
    () => (category === 'all' ? galleryItems : galleryItems.filter((item) => item.category === category)),
    [category],
  );
  const totalRef = useRef(filtered.length);
  totalRef.current = filtered.length;

  const isOpen = lightboxIndex !== null;
  const safeIndex = lightboxIndex !== null && lightboxIndex < filtered.length ? lightboxIndex : null;
  const current = safeIndex !== null ? filtered[safeIndex] : null;

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const stepLightbox = useCallback((direction: 1 | -1) => {
    setLightboxIndex((index) => {
      if (index === null) return index;
      const total = totalRef.current;
      if (total <= 0) return null;
      return (index + direction + total) % total;
    });
  }, []);

  const selectCategory = (next: string) => {
    setLightboxIndex(null);
    setCategory(next);
  };

  /* Scroll lock, messenger back button, initial focus and focus restore. */
  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.classList.add('no-scroll');
    showBackButton(closeLightbox);
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 80);

    return () => {
      document.body.classList.remove('no-scroll');
      hideBackButton(closeLightbox);
      window.clearTimeout(focusTimer);
      const trigger = triggerRef.current;
      if (trigger && document.contains(trigger)) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [isOpen, closeLightbox]);

  /* Keyboard: Escape closes, arrows navigate (RTL: left = next), Tab is trapped. */
  useEffect(() => {
    if (!isOpen) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(1);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(-1);
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'),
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
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeLightbox, stepLightbox]);

  const openLightbox = (index: number, event: ReactMouseEvent<HTMLButtonElement>) => {
    triggerRef.current = event.currentTarget;
    setLightboxIndex(index);
  };

  const handleBackdrop = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) closeLightbox();
  };

  return (
    <section id="gallery" className="section section--paper gallery" aria-labelledby="gallery-title">
      <div className="container">
        <div className="section-head gallery__head reveal">
          <div className="section-head__text">
            <p className="eyebrow">{texts.galleryEyebrow}</p>
            <h2 id="gallery-title" className="section-title">
              {texts.galleryTitle}
            </h2>
            <p className="section-lead">{texts.galleryLead}</p>
          </div>
          <p className="gallery__hint">
            <ZoomIn size={16} aria-hidden="true" />
            برای دیدن جزئیات روی هر نمونه بزن
          </p>
        </div>

        <div className="gallery__bar reveal" style={revealDelay(80)}>
          <div className="gallery__filters" role="group" aria-label="فیلتر دسته‌بندی نمونه‌کارها">
            {galleryCategories.map((cat) => {
              const active = category === cat.id;
              const count =
                cat.id === 'all'
                  ? galleryItems.length
                  : galleryItems.filter((item) => item.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`chip gallery__filter${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => selectCategory(cat.id)}
                >
                  <span>{cat.label}</span>
                  <span className="gallery__filter-count" aria-hidden="true">
                    {toPersianDigits(count)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="gallery__count" aria-live="polite">
            {toPersianDigits(filtered.length)} نمونه
          </p>
        </div>

        <ul
          className={`gallery__grid reveal${category === 'all' ? ' gallery__grid--all' : ' gallery__grid--filtered'}`}
          style={revealDelay(140)}
        >
          {filtered.map((item, index) => (
            <li
              key={`${category}-${item.id}`}
              className="gallery__cell"
              style={{ '--i': index } as CSSProperties}
            >
              <button
                type="button"
                className="gallery__card"
                onClick={(event) => openLightbox(index, event)}
                aria-label={`مشاهدهٔ جزئیات ${item.title}، دستهٔ ${item.categoryLabel}، اثر ${item.barberName}`}
              >
                <span className="gallery__media">
                  <img
                    src={resolveImage(item.image)}
                    alt={item.alt}
                    width={800}
                    height={1000}
                    loading="lazy"
                    decoding="async"
                    onError={fadeBrokenImage}
                  />
                </span>
                <span className="gallery__shade" aria-hidden="true" />
                <span className="gallery__top">
                  <span className="gallery__cat">{item.categoryLabel}</span>
                  <span className="gallery__zoom" aria-hidden="true">
                    <Maximize2 size={16} />
                  </span>
                </span>
                <span className="gallery__caption">
                  <span className="gallery__title">{item.title}</span>
                  <span className="gallery__barber">
                    <Scissors size={13} aria-hidden="true" />
                    {item.barberName}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {current && safeIndex !== null ? (
        <div
          ref={dialogRef}
          className="gallery__lightbox"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-title"
          onMouseDown={handleBackdrop}
        >
          <button
            ref={closeBtnRef}
            type="button"
            className="gallery__lb-close"
            aria-label="بستن نمایش تصویر"
            onClick={closeLightbox}
          >
            <X size={22} aria-hidden="true" />
          </button>

          <div className="gallery__lb-card">
            <figure className="gallery__lb-figure">
              <div className="gallery__lb-media">
                <img
                  key={current.id}
                  className="gallery__lb-img"
                  src={resolveImage(current.image)}
                  alt={current.alt}
                  width={900}
                  height={1100}
                  decoding="async"
                  onError={fadeBrokenImage}
                />
                <span className="gallery__lb-count">
                  {padTwo(safeIndex + 1)}
                  <span aria-hidden="true"> / </span>
                  {padTwo(filtered.length)}
                </span>
              </div>

              <figcaption className="gallery__lb-info">
                <span className="chip chip--brass gallery__lb-chip">{current.categoryLabel}</span>
                <h3 id="lightbox-title" className="gallery__lb-title">
                  {current.title}
                </h3>
                <p className="gallery__lb-caption">{current.alt}.</p>

                <div className="gallery__lb-barber">
                  <span className="gallery__lb-barber-icon" aria-hidden="true">
                    <Scissors size={17} />
                  </span>
                  <span className="gallery__lb-barber-text">
                    <small>اجرا توسط</small>
                    <strong>{current.barberName}</strong>
                  </span>
                </div>

                <div className="gallery__lb-nav">
                  <button
                    type="button"
                    className="gallery__lb-navbtn"
                    onClick={() => stepLightbox(-1)}
                    aria-label="نمونهٔ قبلی"
                  >
                    <ChevronRight size={20} aria-hidden="true" />
                    قبلی
                  </button>
                  <button
                    type="button"
                    className="gallery__lb-navbtn"
                    onClick={() => stepLightbox(1)}
                    aria-label="نمونهٔ بعدی"
                  >
                    بعدی
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                </div>
              </figcaption>
            </figure>
          </div>
        </div>
      ) : null}
    </section>
  );
}
