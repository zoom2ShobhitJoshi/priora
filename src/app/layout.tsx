import type {Metadata, Viewport} from 'next';
import {Hanken_Grotesk} from 'next/font/google';
import {Analytics} from '@vercel/analytics/next';
import {THEME_SCRIPT} from '@/lib/theme';
import './globals.css';

const body = Hanken_Grotesk({
  variable: '--font-body',
  subsets: ['latin'],
});

export const viewport: Viewport = {
  themeColor: '#06291f',
  // Pages run under the iPhone's clock and home bar, and make room for them.
  viewportFit: 'cover',
};

// Time for a task change to reach Google Calendar after the page has answered.
export const maxDuration = 60;

const APP_TITLE = 'Priora — Priority Board';

export const metadata: Metadata = {
  // Shared links need a full address for the preview picture.
  metadataBase: new URL('https://priora-one-rho.vercel.app'),
  title: {default: APP_TITLE, template: '%s · Priora'},
  description:
    'A personal board that keeps your tasks in order, shows what is due next and reminds you on time.',
  // The app's address opens the sign-in page, whose own title says too little.
  openGraph: {type: 'website', siteName: 'Priora', title: APP_TITLE},
  twitter: {card: 'summary_large_image', title: APP_TITLE},
  appleWebApp: {
    capable: true,
    title: 'Priora',
    statusBarStyle: 'black-translucent',
  },
};

export default function RootLayout({children}: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${body.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{__html: THEME_SCRIPT}} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
