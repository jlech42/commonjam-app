'use client'

import { useRef, useState } from 'react'
import { Maximize2, Smartphone, Tablet } from 'lucide-react'
import styles from './preview.module.css'

export function Viewports() {
  const [width, resize] = useState(390)
  const screen = useRef<HTMLIFrameElement>(null)

  return (
    <main className={styles.stage}>
      <nav className={styles.choices} aria-label="Preview size">
        <button aria-pressed={width === 390} onClick={() => resize(390)}>
          <Smartphone size={17} /> Phone
        </button>
        <button aria-pressed={width === 768} onClick={() => resize(768)}>
          <Tablet size={17} /> Tablet
        </button>
        <button
          onClick={() => {
            const page = screen.current?.contentWindow?.location
            window.location.assign(page?.origin === window.location.origin ? page.href : '/')
          }}
        >
          <Maximize2 size={16} /> Full size
        </button>
      </nav>
      <iframe ref={screen} src="/" width={width} className={styles.screen} title="CommonJam site" />
    </main>
  )
}
