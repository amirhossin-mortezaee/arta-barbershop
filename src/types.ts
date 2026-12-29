export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type PlatformKind = 'web' | 'bale' | 'telegram';
export type ToastTone = 'success' | 'error' | 'info';
export type ToastFn = (message: string, tone?: ToastTone) => void;
export type AdminRange = 'upcoming' | 'today' | 'all';

export interface ShopInfo {
  name: string;
  latinName: string;
  tagline: string;
  phone: string;
  phoneDisplay: string;
  mobile: string;
  mobileDisplay: string;
  address: string;
  addressShort: string;
  coordinates: { lat: number; lng: number };
  mapUrl: string;
  instagram: string;
  instagramHandle: string;
  whatsapp: string;
  telegram: string;
  bale: string;
  established: number;
}

export interface BookingRules {
  slotStepMinutes: number;
  windowDays: number;
  minLeadMinutes: number;
  cancelDeadlineMinutes: number;
  autoConfirm: boolean;
}

export interface OpeningHours {
  day: number;
  label: string;
  open: string;
  close: string;
}

export interface Service {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  includes: string[];
  price: number;
  duration: number;
  icon: string;
  popular: boolean;
}

export interface Barber {
  id: string;
  name: string;
  role: string;
  experienceYears: number;
  bio: string;
  avatar: string;
  specialties: string[];
  workDays: number[];
  instagram: string;
}

export interface Catalog {
  shop: ShopInfo;
  booking: BookingRules;
  hours: OpeningHours[];
  services: Service[];
  barbers: Barber[];
}

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  barberName: string;
  image: string;
  alt: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: ToastTone;
}

export interface BookingPreset {
  serviceId?: string;
  barberId?: string;
  nonce?: number;
}

export interface AvailabilitySlot {
  time: string;
  available: boolean;
}

export interface AvailabilityResponse {
  date: string;
  barberId: string;
  serviceId: string;
  isWorkingDay: boolean;
  slots: AvailabilitySlot[];
  message?: string;
}

export interface CreateBookingInput {
  serviceId: string;
  barberId: string;
  date: string;
  time: string;
  customerName: string;
  customerPhone: string;
  note?: string;
  platform?: PlatformKind;
  initData?: string;
}

export interface Booking {
  code: string;
  serviceId: string;
  barberId: string;
  serviceTitle: string;
  barberName: string;
  date: string;
  time: string;
  endTime: string;
  durationMinutes: number;
  price: number;
  customerName: string;
  customerPhone: string;
  note: string;
  status: BookingStatus;
  platform: PlatformKind;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminStats {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  revenue: number;
}

export interface AdminBookingsResponse {
  bookings: Booking[];
  stats: AdminStats;
  date: string;
  range: AdminRange;
}
