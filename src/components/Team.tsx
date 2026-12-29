import type { CSSProperties, MouseEvent, SyntheticEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { barbers } from '../data/shop';
import { toPersianDigits } from '../lib/format';
import { getPlatform, openExternal } from '../lib/platform';

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function fadeBrokenImage(event: SyntheticEvent<HTMLImageElement>): void {
  event.currentTarget.classList.add('is-missing');
}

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

export interface TeamProps {
  onBook: (barberId: string) => void;
}

export default function Team({ onBook }: TeamProps) {
  const isMiniApp = getPlatform().isMiniApp;

  const handleInstagram = (event: MouseEvent<HTMLAnchorElement>, url: string) => {
    if (!isMiniApp) return;
    event.preventDefault();
    openExternal(url);
  };

  return (
    <section id="team" className="section team" aria-labelledby="team-title">
      <div className="team__bg" aria-hidden="true" />
      <div className="container">
        <div className="section-head team__head reveal">
          <div className="section-head__text">
            <p className="eyebrow">تیم ما</p>
            <h2 id="team-title" className="section-title">
              دست‌هایی که تیپت رو می‌سازن
            </h2>
            <p className="section-lead">
              سه استایلیست، سه سلیقهٔ متفاوت و یک تعهد مشترک: این که از صندلی آرتا با بهترین حالت
              بیرون بیای. آرایشگرت رو خودت انتخاب کن.
            </p>
          </div>
          <span className="chip chip--brass team__head-chip">
            <span className="team__head-dot" aria-hidden="true" />
            نوبت‌دهی اختصاصی با هر استایلیست
          </span>
        </div>

        <ul className="team__grid">
          {barbers.map((barber, index) => {
            const firstName = barber.name.split(' ')[0];
            const featured = index === 1;
            return (
              <li
                key={barber.id}
                className={`team__card reveal${featured ? ' team__card--featured' : ''}`}
                style={revealDelay(100 + index * 110)}
              >
                <article className="team__article" aria-labelledby={`barber-${barber.id}`}>
                  <div className="team__media">
                    <img
                      className="team__img"
                      src={barber.avatar}
                      alt={`پرترهٔ ${barber.name}، ${barber.role}`}
                      width={600}
                      height={750}
                      loading="lazy"
                      decoding="async"
                      onError={fadeBrokenImage}
                    />
                    <span className="team__media-shade" aria-hidden="true" />
                    <span className="team__exp">
                      {toPersianDigits(barber.experienceYears)} سال تجربه
                    </span>
                    <div className="team__identity">
                      <p className="team__role">{barber.role}</p>
                      <h3 id={`barber-${barber.id}`} className="team__name">
                        {barber.name}
                      </h3>
                    </div>
                  </div>

                  <div className="team__body">
                    <p className="team__bio">{barber.bio}</p>
                    <ul className="team__tags" aria-label={`تخصص‌های ${barber.name}`}>
                      {barber.specialties.map((specialty) => (
                        <li key={specialty} className="chip team__tag">
                          {specialty}
                        </li>
                      ))}
                    </ul>
                    <div className="team__actions">
                      <button
                        type="button"
                        className="btn btn--primary team__book"
                        onClick={() => onBook(barber.id)}
                        aria-label={`رزرو نوبت با ${barber.name}`}
                      >
                        رزرو با {firstName}
                        <ArrowLeft size={17} aria-hidden="true" />
                      </button>
                      <a
                        className="team__insta"
                        href={barber.instagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`اینستاگرام ${barber.name}`}
                        title={`اینستاگرام ${barber.name}`}
                        onClick={(event) => handleInstagram(event, barber.instagram)}
                      >
                        <InstagramIcon size={19} />
                      </a>
                    </div>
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
