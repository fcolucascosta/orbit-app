import type { Metadata, Viewport } from 'next'
import { Space_Grotesk } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"] })

export const metadata: Metadata = {
  title: 'Orbit',
  description: 'Habit tracking for your daily life',
  generator: 'v0.app',
  icons: {
    icon: '/logomarca.svg',
    apple: { url: '/apple-touch-icon.png', sizes: '180x180' },
  },
  appleWebApp: {
    capable: true,
    title: 'Orbit',
    statusBarStyle: 'black',
  },
}

export const viewport: Viewport = {
  themeColor: '#111111',
  colorScheme: 'dark',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${spaceGrotesk.className} antialiased`}>
        {children}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  )
}
