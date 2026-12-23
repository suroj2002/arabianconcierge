import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import './globals.css'

export const metadata: Metadata = {
  title: 'Arabian Concierge — Direct GCC VIP Reservation & Slot-Lock Platform',
  description:
    'Instant 20% deposit slot lock, 24/7 strict-guardrail AI concierge, and verified direct operator booking across Dubai, Riyadh, Jeddah, Doha, and Muscat.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://arabianconcierge.com'),
  openGraph: {
    type: 'website',
    url: 'https://arabianconcierge.com',
    title: 'Arabian Concierge — Direct GCC Luxury Booking & AI Concierge',
    description:
      'Private yachts, protocol chauffeurs, exotic supercars, and private villas across the Gulf with instant slot lock.',
    images: ['/images/yacht-hero.webp'],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = cookies()
  const rawLang = cookieStore.get('lang')?.value
  const lang = rawLang === 'ru' || rawLang === 'ar' ? rawLang : 'en'
  // Default to Sunlit Iridescent Pearl & 24K Champagne Gold ('light') for bright luxury appeal; user can toggle Dark anytime
  const theme = cookieStore.get('theme')?.value === 'dark' ? 'dark' : 'light'

  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-theme={theme} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Tajawal:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
