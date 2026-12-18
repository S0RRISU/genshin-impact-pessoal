import type { Metadata } from 'next';
import './globals.css';

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') ||
  'https://teyvat-nexus.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Teyvat Nexus — Vitrine, Builds Ideais, Metas e Jornada de Genshin Impact',
    template: '%s | Teyvat Nexus'
  },
  description:
    'Teyvat Nexus: acompanhe resina, bule, comissões, builds ideais, metas de pré-farm, histórico de desejos, calendário de eventos e exploração em Genshin Impact.',
  applicationName: 'Teyvat Nexus',
  keywords: [
    'Teyvat Nexus',
    'Genshin Impact',
    'builds Genshin Impact',
    'metas Genshin Impact',
    'desejos Genshin Impact',
    'calendário eventos Genshin',
    'resina Genshin Impact',
    'abismo espiral',
    'teatro imaginário'
  ],
  alternates: {
    canonical: '/'
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: SITE_URL,
    siteName: 'Teyvat Nexus',
    title: 'Teyvat Nexus — Vitrine, Builds Ideais, Metas e Jornada de Genshin Impact',
    description:
      'Acompanhe sua conta de Genshin Impact em tempo real: builds ideais, resina, desejos, metas, calendário e exploração.'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Teyvat Nexus — Genshin Impact',
    description:
      'Builds ideais, metas de pré-farm, desejos, calendário de eventos e exploração em Genshin Impact.'
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1
    }
  }
};

const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Teyvat Nexus',
  alternateName: ['TeyvatNexus', 'Teyvat Nexus Genshin'],
  url: SITE_URL,
  inLanguage: 'pt-BR',
  description:
    'Plataforma de Genshin Impact com análise de builds ideais, metas, desejos, calendário de eventos e exploração.'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=JetBrains+Mono:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
      </head>
      <body className="font-sans antialiased selection:bg-amber-400/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
