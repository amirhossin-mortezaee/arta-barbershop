import { CalendarDays, CalendarPlus, Phone } from 'lucide-react';
import { useContent } from '../lib/content';

export interface MobileBarProps {
  onBook: () => void;
  onMyBookings: () => void;
}

export default function MobileBar({ onBook, onMyBookings }: MobileBarProps) {
  const { shop } = useContent();
  return (
    <div className="mobile-bar" role="region" aria-label="دسترسی سریع رزرو">
      <div className="mobile-bar__inner">
        <button type="button" className="btn btn--primary mobile-bar__book" onClick={onBook}>
          <CalendarPlus size={19} aria-hidden="true" />
          رزرو نوبت
        </button>
        <button
          type="button"
          className="mobile-bar__btn"
          onClick={onMyBookings}
          aria-label="نوبت‌های من"
          title="نوبت‌های من"
        >
          <CalendarDays size={20} aria-hidden="true" />
        </button>
        <a
          className="mobile-bar__btn"
          href={`tel:${shop.phone}`}
          aria-label={`تماس با ${shop.name}: ${shop.phoneDisplay}`}
          title="تماس تلفنی"
        >
          <Phone size={20} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
