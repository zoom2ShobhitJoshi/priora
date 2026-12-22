import type {Metadata, Viewport} from 'next';
import {Hanken_Grotesk} from 'next/font/google';
import {Analytics} from '@vercel/analytics/next';
import {THEME_SCRIPT} from '@/lib/theme';
import './globals.css';

const body = Hanken_Grotesk({
  variable: '--font-body',
  subsets: ['latin'],
});

export const viewport: Viewport = {themeColor: '#06291f'};

export const metadata: Metadata = {
  title: 'Priora — Priority Board',
  description:
    'Personal kanban for priorities with IST reminders and a notifications inbox.',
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
