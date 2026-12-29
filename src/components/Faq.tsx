import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ChevronDown, Phone, PhoneCall, Smartphone } from 'lucide-react';
import { useContent } from '../lib/content';
import { toPersianDigits } from '../lib/format';

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

export default function Faq() {
  const { faqs, shop, texts } = useContent();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="section section--light faq" aria-labelledby="faq-title">
      <div className="faq__bg" aria-hidden="true" />
      <div className="container faq__inner">
        <div className="faq__aside reveal">
          <p className="eyebrow">{texts.faqEyebrow}</p>
          <h2 id="faq-title" className="section-title">
            {texts.faqTitle}
          </h2>
          <p className="section-lead">{texts.faqLead}</p>

          <div className="faq__contact">
            <span className="faq__contact-icon" aria-hidden="true">
              <PhoneCall size={22} strokeWidth={1.8} />
            </span>
            <h3 className="faq__contact-title">جوابت رو پیدا نکردی؟</h3>
            <p className="faq__contact-text">
              یه تماس کوتاه، سریع‌ترین راه برای هماهنگی، جابه‌جایی نوبت یا هر سؤالی دربارهٔ خدماتمه.
            </p>

            <ul className="faq__numbers">
              <li>
                <a href={`tel:${shop.phone}`}>
                  <span className="faq__num-icon" aria-hidden="true">
                    <Phone size={16} />
                  </span>
                  <span className="faq__num-text">
                    <small>تلفن ثابت</small>
                    <strong dir="ltr">{shop.phoneDisplay}</strong>
                  </span>
                </a>
              </li>
              <li>
                <a href={`tel:${shop.mobile}`}>
                  <span className="faq__num-icon" aria-hidden="true">
                    <Smartphone size={16} />
                  </span>
                  <span className="faq__num-text">
                    <small>موبایل / واتساپ</small>
                    <strong dir="ltr">{shop.mobileDisplay}</strong>
                  </span>
                </a>
              </li>
            </ul>

            <a className="btn btn--primary btn--block faq__call" href={`tel:${shop.phone}`}>
              <PhoneCall size={18} aria-hidden="true" />
              تماس با ما
            </a>
          </div>
        </div>

        <div className="faq__list reveal" style={revealDelay(120)}>
          {faqs.map((item, index) => {
            const open = openIndex === index;
            const triggerId = `faq-trigger-${index}`;
            const panelId = `faq-panel-${index}`;
            return (
              <div key={item.q} className={`faq__item${open ? ' is-open' : ''}`}>
                <h3 className="faq__q">
                  <button
                    type="button"
                    id={triggerId}
                    className="faq__trigger"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(open ? null : index)}
                  >
                    <span className="faq__num" aria-hidden="true">
                      {toPersianDigits(String(index + 1).padStart(2, '0'))}
                    </span>
                    <span className="faq__question">{item.q}</span>
                    <span className="faq__chevron" aria-hidden="true">
                      <ChevronDown size={19} />
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  className="faq__panel"
                  role="region"
                  aria-labelledby={triggerId}
                  aria-hidden={!open}
                >
                  <div className="faq__panel-inner">
                    <p className="faq__answer">{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
