import React from 'react';
import {
  MessageSquare,
  Heart,
  Utensils,
  Smile,
  Stethoscope,
  Home,
  AlertTriangle,
  Users,
  Phone,
  Pill,
  Droplets,
  Moon,
  Bath,
  Tv,
  Hand,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Clock,
  Star,
  Thermometer,
  Activity,
  Shirt,
  Sun,
  Volume2,
  Coffee,
  Apple,
  User,
} from 'lucide-react';

/**
 * Custom offline-safe AAC pictograms (flat, high-contrast, friendly symbols).
 * If a caregiver uploads a real photo (imageUrl), that photo is displayed instead.
 */
const CUSTOM_SVGS = {
  water: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M18 14h28l-4 38a4 4 0 0 1-4 3.6H26A4 4 0 0 1 22 52l-4-38z" fill="#E0F2FE" stroke="#0284C7" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20.5 28c4-3 8 3 11.5 0s7.5-3 11.5 0l-2 23a2 2 0 0 1-2 1.8H24.5a2 2 0 0 1-2-1.8l-2-23z" fill="#38BDF8" />
      <circle cx="28" cy="39" r="2.2" fill="#E0F2FE" />
      <circle cx="36" cy="45" r="1.8" fill="#E0F2FE" />
    </svg>
  ),
  rice: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M16 32c0-10 7-18 16-18s16 8 16 18H16z" fill="#FFFFFF" stroke="#D97706" strokeWidth="3" />
      <circle cx="25" cy="24" r="2.2" fill="#FCD34D" />
      <circle cx="33" cy="21" r="2.2" fill="#FCD34D" />
      <circle cx="39" cy="26" r="2.2" fill="#FCD34D" />
      <path d="M11 32h42l-4 14a8 8 0 0 1-7.7 6H22.7a8 8 0 0 1-7.7-6l-4-14z" fill="#F59E0B" stroke="#B45309" strokeWidth="3" strokeLinejoin="round" />
      <path d="M23 52h18v4H23z" fill="#B45309" rx="2" />
    </svg>
  ),
  milk: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M22 14h20l4 10v28a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V24l4-10z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="3" strokeLinejoin="round" />
      <rect x="22" y="10" width="20" height="5" rx="2" fill="#38BDF8" stroke="#0284C7" strokeWidth="2.5" />
      <rect x="18" y="30" width="28" height="14" fill="#BAE6FD" />
      <path d="M32 33c-3 3.5-4.5 5.4-4.5 7.2a4.5 4.5 0 0 0 9 0C36.5 38.4 35 36.5 32 33z" fill="#0284C7" />
    </svg>
  ),
  fruits: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 18c0-5 4-9 9-9-1 5-4 8-9 9z" fill="#16A34A" />
      <path d="M31 18c-3-5-8-6-11-5" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="36" r="14" fill="#EF4444" stroke="#B91C1C" strokeWidth="3" />
      <circle cx="42" cy="39" r="11" fill="#F97316" stroke="#C2410C" strokeWidth="3" />
      <path d="M19 30c-1 2-1.5 4-1 6" stroke="#FCA5A5" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  food: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="36" r="20" fill="#FFFBEB" stroke="#D97706" strokeWidth="3.5" />
      <circle cx="32" cy="36" r="12" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2.5" />
      <path d="M16 14v12M12 14v8a4 4 0 0 0 8 0v-8M16 26v6" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
      <path d="M48 14c3 0 5 4 5 8s-2 6-5 6v6" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  tea: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M24 14c0-3 3-3 3-6M32 14c0-3 3-3 3-6" stroke="#B45309" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M14 24h28v18a12 12 0 0 1-12 12h-4a12 12 0 0 1-12-12V24z" fill="#FEF3C7" stroke="#B45309" strokeWidth="3" />
      <path d="M42 28h5a6 6 0 0 1 0 12h-5" stroke="#B45309" strokeWidth="3" />
      <rect x="12" y="54" width="32" height="4" rx="2" fill="#D97706" />
    </svg>
  ),
  happy: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#FDE047" stroke="#CA8A04" strokeWidth="3" />
      <circle cx="23" cy="26" r="3.5" fill="#713F12" />
      <circle cx="41" cy="26" r="3.5" fill="#713F12" />
      <path d="M20 37c3 7 8 10 12 10s9-3 12-10" stroke="#713F12" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="17" cy="34" r="3" fill="#FCA5A5" opacity="0.65" />
      <circle cx="47" cy="34" r="3" fill="#FCA5A5" opacity="0.65" />
    </svg>
  ),
  sad: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#BFDBFE" stroke="#1D4ED8" strokeWidth="3" />
      <circle cx="23" cy="26" r="3.5" fill="#1E3A8A" />
      <circle cx="41" cy="26" r="3.5" fill="#1E3A8A" />
      <path d="M22 44c3-5 7-7 10-7s7 2 10 7" stroke="#1E3A8A" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M44 31c2 3 3 5 3 7a3 3 0 0 1-6 0c0-2 1-4 3-7z" fill="#3B82F6" />
    </svg>
  ),
  angry: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#FCA5A5" stroke="#DC2626" strokeWidth="3" />
      <path d="M18 22l9 4M46 22l-9 4" stroke="#7F1D1D" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="23" cy="30" r="3.2" fill="#7F1D1D" />
      <circle cx="41" cy="30" r="3.2" fill="#7F1D1D" />
      <path d="M22 45c4-4 16-4 20 0" stroke="#7F1D1D" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  ),
  scared: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#E9D5FF" stroke="#7E22CE" strokeWidth="3" />
      <circle cx="23" cy="27" r="4.5" fill="#FFFFFF" stroke="#581C87" strokeWidth="2.5" />
      <circle cx="41" cy="27" r="4.5" fill="#FFFFFF" stroke="#581C87" strokeWidth="2.5" />
      <circle cx="23" cy="27" r="1.8" fill="#581C87" />
      <circle cx="41" cy="27" r="1.8" fill="#581C87" />
      <ellipse cx="32" cy="43" rx="6" ry="7" fill="#581C87" />
    </svg>
  ),
  tired: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#E2E8F0" stroke="#475569" strokeWidth="3" />
      <path d="M18 28h10M36 28h10" stroke="#334155" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M26 43h12" stroke="#334155" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M44 12h8l-8 9h8" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  love: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 54s-20-12.6-20-26.5A11.5 11.5 0 0 1 32 19a11.5 11.5 0 0 1 20 8.5C52 41.4 32 54 32 54z" fill="#F43F5E" stroke="#BE123C" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 26a5 5 0 0 1 5-5" stroke="#FFE4E6" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  pain: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 8l6 14 14-6-6 14 14 6-14 6 6 14-14-6-6 14-6-14-14 6 6-14-14-6 14-6-6-14 14 6 6-14z" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="10" fill="#EF4444" />
      <path d="M32 26v7M32 37.5h.01" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  ),
  medicine: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <g transform="rotate(-38 32 32)">
        <rect x="14" y="21" width="36" height="22" rx="11" fill="#FFFFFF" stroke="#0F766E" strokeWidth="3" />
        <path d="M32 21h7a11 11 0 0 1 0 22h-7V21z" fill="#14B8A6" stroke="#0F766E" strokeWidth="3" />
      </g>
      <circle cx="22" cy="40" r="2.2" fill="#99F6E4" />
    </svg>
  ),
  doctor: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="14" y="14" width="36" height="36" rx="10" fill="#E0F2FE" stroke="#0284C7" strokeWidth="3" />
      <path d="M27 24h10v6h6v10h-6v6H27v-6h-6V30h6v-6z" fill="#0284C7" />
    </svg>
  ),
  sleep: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M40 14a18 18 0 1 0 12 31 15 15 0 0 1-12-31z" fill="#818CF8" stroke="#4338CA" strokeWidth="3" strokeLinejoin="round" />
      <path d="M36 14h10l-10 10h10" stroke="#4338CA" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18" cy="18" r="2.5" fill="#FDE047" />
    </svg>
  ),
  toilet: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="18" y="12" width="14" height="22" rx="3" fill="#E2E8F0" stroke="#0F766E" strokeWidth="3" />
      <path d="M18 34h28a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10z" fill="#FFFFFF" stroke="#0F766E" strokeWidth="3" />
      <path d="M24 44l-2 10h18l-2-10" fill="#CBD5E1" stroke="#0F766E" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  ),
  bath: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M12 34h40v8a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12v-8z" fill="#E0F2FE" stroke="#0284C7" strokeWidth="3" />
      <path d="M18 34V18a6 6 0 0 1 12 0v2" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
      <circle cx="38" cy="24" r="5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
      <circle cx="48" cy="17" r="3.5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.2" />
    </svg>
  ),
  help: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#DC2626" stroke="#991B1B" strokeWidth="3" />
      <path d="M32 18v18" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
      <circle cx="32" cy="45.5" r="3.5" fill="#FFFFFF" />
    </svg>
  ),
  call_family: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#FEE2E2" stroke="#DC2626" strokeWidth="3" />
      <path d="M22 18l6 2-2 7c2 4 6 8 10 10l7-2 2 6c-1 5-6 8-11 7-10-2-19-11-21-21-1-5 2-10 7-11z" fill="#DC2626" stroke="#991B1B" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  danger: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 10L56 52H8L32 10z" fill="#FEF08A" stroke="#DC2626" strokeWidth="4" strokeLinejoin="round" />
      <path d="M32 25v13" stroke="#991B1B" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="44.5" r="3" fill="#991B1B" />
    </svg>
  ),
  hello: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="3" />
      <path d="M25 36V21a3 3 0 0 1 6 0v10M31 30V18a3 3 0 0 1 6 0v12M37 31V21a3 3 0 0 1 6 0v14c0 9-5 14-12 14s-12-5-12-12v-7a3 3 0 0 1 6 0v6" fill="#FDE68A" stroke="#4F46E5" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  thankyou: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="3" />
      <path d="M32 18c4-5 12-4 12 4 0 9-12 18-12 18S20 31 20 22c0-8 8-9 12-4z" fill="#EC4899" stroke="#BE185D" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M18 46h28" stroke="#4F46E5" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  ),
  sorry: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#FEF3C7" stroke="#D97706" strokeWidth="3" />
      <path d="M32 16l-6 18 6 14 6-14-6-18z" fill="#FDE68A" stroke="#B45309" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M24 36l8-6 8 6" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  person_i: (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="21" r="10" fill="#FDE68A" stroke="#B45309" strokeWidth="3" />
      <path d="M16 52c0-9 7-16 16-16s16 7 16 16" fill="#F59E0B" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
};

const LUCIDE_MAP = {
  utensils: Utensils,
  smile: Smile,
  health: Stethoscope,
  home: Home,
  emergency: AlertTriangle,
  social: Users,
  phone: Phone,
  pill: Pill,
  droplets: Droplets,
  moon: Moon,
  bath: Bath,
  tv: Tv,
  hand: Hand,
  yes: CheckCircle2,
  no: XCircle,
  question: HelpCircle,
  wait: Clock,
  star: Star,
  fever: Thermometer,
  activity: Activity,
  clothes: Shirt,
  sun: Sun,
  volume: Volume2,
  coffee: Coffee,
  apple: Apple,
  user: User,
  heart: Heart,
  message: MessageSquare,
};

export function SymbolIcon({
  icon = 'message',
  imageUrl = '',
  alt = '',
  size = 56,
  color = 'currentColor',
  className = '',
}) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        className={`symbol-photo ${className}`}
        style={{ width: size, height: size, objectFit: 'cover', borderRadius: 14 }}
      />
    );
  }

  if (CUSTOM_SVGS[icon]) {
    return (
      <span
        className={`symbol-svg ${className}`}
        style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      >
        {CUSTOM_SVGS[icon]}
      </span>
    );
  }

  const LucideIcon = LUCIDE_MAP[icon] || MessageSquare;
  return (
    <LucideIcon
      size={Math.round(size * 0.72)}
      strokeWidth={2.2}
      color={color}
      className={className}
      aria-hidden="true"
    />
  );
}

export const ICON_CHOICES = [
  { id: 'water', label: 'Water' },
  { id: 'food', label: 'Food' },
  { id: 'rice', label: 'Rice' },
  { id: 'milk', label: 'Milk' },
  { id: 'fruits', label: 'Fruits' },
  { id: 'tea', label: 'Tea' },
  { id: 'happy', label: 'Happy' },
  { id: 'sad', label: 'Sad' },
  { id: 'angry', label: 'Angry' },
  { id: 'scared', label: 'Scared' },
  { id: 'tired', label: 'Tired' },
  { id: 'love', label: 'Love' },
  { id: 'pain', label: 'Pain' },
  { id: 'medicine', label: 'Medicine' },
  { id: 'doctor', label: 'Doctor' },
  { id: 'fever', label: 'Fever' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'toilet', label: 'Toilet' },
  { id: 'bath', label: 'Bath' },
  { id: 'tv', label: 'TV' },
  { id: 'home', label: 'Home' },
  { id: 'clothes', label: 'Clothes' },
  { id: 'help', label: 'Help' },
  { id: 'call_family', label: 'Call' },
  { id: 'danger', label: 'Danger' },
  { id: 'hello', label: 'Hello' },
  { id: 'thankyou', label: 'Thanks' },
  { id: 'sorry', label: 'Sorry' },
  { id: 'yes', label: 'Yes' },
  { id: 'no', label: 'No' },
  { id: 'wait', label: 'Wait' },
  { id: 'person_i', label: 'Person' },
  { id: 'star', label: 'Star' },
  { id: 'message', label: 'Message' },
];
