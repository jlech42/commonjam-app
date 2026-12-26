import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import styles from './info-page.module.css'

export type Section = { id: string; title: string; body: ReactNode }

export function infoMetadata(title: string, description: string): Metadata {
  return { title: title + ' · CommonJam', description }
}

export function InfoPage({ title, intro, sections }: { title: string; intro: string; sections: Section[] }) {
  return (
    <>
      <header className={styles.header}>
        <div className={styles.wrap}>
          <Image unoptimized src="/art/signature-primary.svg" alt="CommonJam" width={182} height={25} />
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Load the feed with fresh session state. */}
          <a href="/" className="plain">
            <ArrowLeft aria-hidden size={17} /> Projects
          </a>
        </div>
      </header>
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
              <section key={s.id} id={s.id}>
                <h2>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      </main>
    </>
  )
}
