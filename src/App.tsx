import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import Header from './components/Header';
import Hero from './components/Hero';
import Services from './components/Services';
import About from './components/About';
import Gallery from './components/Gallery';
import Team from './components/Team';
import Testimonials from './components/Testimonials';
import Faq from './components/Faq';
import Location from './components/Location';
import Footer from './components/Footer';
import MobileBar from './components/MobileBar';
import BookingModal from './components/BookingModal';
import MyBookingsModal from './components/MyBookingsModal';
import AdminPanel from './components/AdminPanel';
import { useScrollReveal } from './hooks/useScrollReveal';
import { warmupDataMode } from './lib/api';
import { initContent } from './lib/content';
import { getPlatform } from './lib/platform';
import type { Booking, BookingPreset, ToastFn, ToastMessage } from './types';

function isAdminEntry(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === '/admin' || new URLSearchParams(window.location.search).has('admin');
}

export default function App() {
  const platform = getPlatform();
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingPreset, setBookingPreset] = useState<BookingPreset | undefined>(undefined);
  const [myBookingsOpen, setMyBookingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(() => isAdminEntry());
  const [bookingsVersion, setBookingsVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useScrollReveal();

  useEffect(() => {
    void initContent();
    void warmupDataMode();
  }, []);

  const toast = useCallback<ToastFn>((message, tone = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 4600);
  }, []);

  const handleBook = useCallback((preset?: BookingPreset) => {
    setBookingPreset(preset ? { ...preset, nonce: Date.now() } : undefined);
    setBookingOpen(true);
  }, []);

  const handleBookService = useCallback((serviceId: string) => handleBook({ serviceId }), [handleBook]);
  const handleBookBarber = useCallback((barberId: string) => handleBook({ barberId }), [handleBook]);
  const handleBookPlain = useCallback(() => handleBook(), [handleBook]);

  const handleBooked = useCallback((_booking: Booking) => {
    setBookingsVersion((value) => value + 1);
  }, []);

  const handleCloseBooking = useCallback(() => setBookingOpen(false), []);
  const handleOpenMyBookings = useCallback(() => setMyBookingsOpen(true), []);
  const handleCloseMyBookings = useCallback(() => setMyBookingsOpen(false), []);
  const handleOpenAdmin = useCallback(() => setAdminOpen(true), []);
  const handleCloseAdmin = useCallback(() => setAdminOpen(false), []);

  const appClassName = useMemo(
    () => ['app', platform.isMiniApp ? 'is-miniapp' : 'is-web', `platform-${platform.kind}`].join(' '),
    [platform.isMiniApp, platform.kind],
  );

  return (
    <div className={appClassName} dir="rtl">
      <Header onBook={handleBookPlain} onMyBookings={handleOpenMyBookings} />

      <main id="main">
        <Hero onBook={handleBookPlain} />
        <Services onBook={handleBookService} />
        <About />
        <Gallery />
        <Team onBook={handleBookBarber} />
        <Testimonials />
        <Faq />
        <Location />
      </main>

      <Footer onBook={handleBookPlain} onAdmin={handleOpenAdmin} />
      <MobileBar onBook={handleBookPlain} onMyBookings={handleOpenMyBookings} />

      <BookingModal
        open={bookingOpen}
        preset={bookingPreset}
        onClose={handleCloseBooking}
        onBooked={handleBooked}
        toast={toast}
      />
      <MyBookingsModal
        open={myBookingsOpen}
        version={bookingsVersion}
        onClose={handleCloseMyBookings}
        onBook={handleBookPlain}
        toast={toast}
      />
      <AdminPanel open={adminOpen} onClose={handleCloseAdmin} toast={toast} />

      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast--${item.tone}`} role="status">
            {item.tone === 'success' ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : item.tone === 'error' ? (
              <AlertCircle size={18} aria-hidden="true" />
            ) : (
              <Info size={18} aria-hidden="true" />
            )}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
