import './globals.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'দোকান খাতা', description: 'দোকান ম্যানেজমেন্ট সফটওয়্যার' };
export const viewport = { themeColor: '#0f6b57', width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="bn"><body suppressHydrationWarning>{children}</body></html>;
}
