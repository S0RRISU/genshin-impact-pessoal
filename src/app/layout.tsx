import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Teyvat Nexus — Vitrine, Builds Ideais, Metas e Conta',
  description:
    'Plataforma pessoal de Genshin Impact com análise de build ideal por personagem, galeria em cards colecionáveis, exploração e sincronização real.'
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
      </head>
      <body className="font-sans antialiased selection:bg-amber-400/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
