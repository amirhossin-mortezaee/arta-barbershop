import type { CSSProperties } from 'react';
import { Quote, Scissors, Star } from 'lucide-react';
import { testimonials } from '../data/shop';
import { getInitials, toPersianDigits } from '../lib/format';

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

const REVIEWS_LABEL = `${toPersianDigits(240)}+`;

export default function Testimonials() {
  return (
    <section id="reviews" className="section testimonials" aria-labelledby="reviews-title">
      <div className="testimonials__bg" aria-hidden="true">
        <span className="testimonials__glow" />
        <span className="testimonials__mark-bg font-display" lang="en" dir="ltr">
          REVIEWS
        </span>
      </div>

      <div className="container">
        <div className="section-head testimonials__head">
          <div className="section-head__text reveal">
            <p className="eyebrow">نظر مشتری‌ها</p>
            <h2 id="reviews-title" className="section-title">
              حرف‌هایی که خیالمون رو راحت می‌کنه
            </h2>
            <p className="section-lead">
              رضایت مشتری‌های ثابت آرتا بهترین نمونه‌کار ماست؛ چند تا از نظرهایی که برامون ثبت شده رو
              بخون.
            </p>
          </div>

          <aside className="testimonials__summary reveal" style={revealDelay(100)} aria-label="خلاصهٔ امتیاز مشتری‌ها">
            <div className="testimonials__score-row">
              <span className="testimonials__score">۴٫۹</span>
              <span className="testimonials__score-max">از ۵</span>
            </div>
            <div className="testimonials__stars" role="img" aria-label="امتیاز ۴٫۹ از ۵">
              {[0, 1, 2, 3, 4].map((index) => (
                <Star key={index} size={18} fill="currentColor" aria-hidden="true" />
              ))}
            </div>
            <span className="chip chip--brass testimonials__chip">
              <Star size={14} fill="currentColor" aria-hidden="true" />
              ۴٫۹ از ۵ · بر اساس {REVIEWS_LABEL} نظر
            </span>
          </aside>
        </div>

        <ul className="testimonials__grid">
          {testimonials.map((item, index) => (
            <li key={item.id} className="testimonials__cell reveal" style={revealDelay(120 + index * 110)}>
              <figure className="testimonials__card">
                <Quote className="testimonials__mark" size={46} aria-hidden="true" />

                <div
                  className="testimonials__card-stars"
                  role="img"
                  aria-label={`امتیاز ${toPersianDigits(item.rating)} از ۵`}
                >
                  {[0, 1, 2, 3, 4].map((star) => (
                    <Star
                      key={star}
                      size={16}
                      aria-hidden="true"
                      className={star < item.rating ? 'is-on' : 'is-off'}
                      fill="currentColor"
                    />
                  ))}
                </div>

                <blockquote className="testimonials__quote">
                  <p>{item.text}</p>
                </blockquote>

                <figcaption className="testimonials__person">
                  <span className="testimonials__avatar" aria-hidden="true">
                    {getInitials(item.name)}
                  </span>
                  <span className="testimonials__who">
                    <strong className="testimonials__name">{item.name}</strong>
                    <span className="testimonials__tag">{item.tag}</span>
                  </span>
                  <span className="testimonials__service">
                    <Scissors size={13} aria-hidden="true" />
                    {item.service}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
