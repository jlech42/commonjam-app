import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { shareImage, tagline } from '@/lib/jam'
import styles from './info-page.module.css'

export type Section = { id: string; title: string; body: ReactNode }

// The feed reads its filters and session when the document loads.
export function FeedLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} className={className}>{children}</a>
}

export function infoMetadata(title: string, description: string): Metadata {
  const name = title + ' · CommonJam'
  return {
    title: name,
    description,
    openGraph: {
      title: name,
      description,
      siteName: 'CommonJam',
      images: [{ url: shareImage, width: 1200, height: 630, alt: tagline }],
    },
    twitter: { card: 'summary_large_image', title: name, description, images: [shareImage] },
  }
}

export function InfoHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.wrap}>
        <Image unoptimized src="/art/signature-primary.svg" alt="CommonJam" width={182} height={25} />
        <FeedLink href="/" className="plain">
          <ArrowLeft aria-hidden size={17} /> Projects
        </FeedLink>
      </div>
    </header>
  )
}

export function InfoPage({ title, intro, sections, beta }: { title: string; intro: string; sections: Section[]; beta?: boolean }) {
  return (
    <>
      <InfoHeader />
      <main className={styles.wrap}>
        <div className={styles.intro}>
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
        <div className={styles.body}>
          <nav aria-label="On this page">
            {sections.map((s) => (
              <a key={s.id} href={'#' + s.id}>
                {s.title}
              </a>
            ))}
          </nav>
          <div className={styles.copy}>
            {sections.map((s) => (
              <section key={s.id} id={s.id} tabIndex={-1}>
                <h2>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      </main>
      {!beta && (
        <footer className={styles.footer}>
          <nav className={styles.wrap} aria-label="More about CommonJam">
            {['Guide', 'Terms', 'Privacy'].map((name) => (
              <a key={name} href={'/' + name.toLowerCase()} aria-current={name === title ? 'page' : undefined}>
                {name}
              </a>
            ))}
          </nav>
        </footer>
      )}
    </>
  )
}
