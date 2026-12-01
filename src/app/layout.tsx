import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Manrope, Unbounded } from 'next/font/google';
import { site } from '@/data/site';
import { assetPath } from '@/lib/assetPath';
import { themeBootstrap } from '@/lib/themeBootstrap';
import './globals.css';
import './punk.css';

const bodyFont = Manrope({ subsets: ['cyrillic', 'latin'], weight: 'variable', variable: '--font-body', display: 'swap' });
const displayFont = Unbounded({ subsets: ['cyrillic', 'latin'], weight: 'variable', variable: '--font-display', display: 'swap' });
const technicalFont = JetBrains_Mono({ subsets: ['cyrillic', 'latin'], weight: 'variable', variable: '--font-tech', display: 'swap', preload: false });

export const metadata: Metadata = {
  title: site.metadata.title,
  description: site.metadata.description,
  icons: { icon: { url: assetPath('/favicon.svg?v=original-eye-20261201'), type: 'image/svg+xml' } },
  openGraph: { title: site.metadata.title, description: site.metadata.description, locale: 'ru_RU', type: 'website' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
    { media: '(prefers-color-scheme: light)', color: '#efede8' },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" suppressHydrationWarning className={`${bodyFont.variable} ${displayFont.variable} ${technicalFont.variable}`}>
      {/* Trusted static source only. Postbuild CSP hashes the emitted bootstrap and every Next inline script. */}
      <head><script id="theme-bootstrap" dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body>{children}</body>
    </html>
  );
}

