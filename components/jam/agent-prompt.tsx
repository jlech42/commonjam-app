import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ChevronDown } from 'lucide-react'
import type { Project } from '@/lib/jam'
import { waysToHelp, type Opportunity } from '@/lib/agent-prompt'
import { External } from './actions'
import { Person, useJam } from './context'

function ManualCopy({ text, close }: { text: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.querySelector('textarea')?.select()
  }, [])
  return (
    <dialog ref={dialog} className="prompt-manual" onClose={close} aria-label="Copy prompt manually">
      <h2>Copy the selected prompt</h2>
      <p>Automatic copying is unavailable. Copy this text and paste it into your agent.</p>
      <textarea
        readOnly
        value={text}
        aria-label="Agent instructions"
        onFocus={(e) => e.currentTarget.select()}
      />
      <button className="solid" onClick={() => dialog.current?.close()}>
        Done
      </button>
    </dialog>
  )
}

function Task({ p, item, compact }: { p: Project; item: Opportunity; compact: boolean }) {
  const { toast } = useJam()
  const { text } = item
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!text) return null
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast('Prompt copied. Paste it into your coding agent.')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2400)
    } catch {
      setCopied(false)
      setManual(true)
    }
  }
  const button = (
    <>
      <button
        type="button"
        className="prompt-copy"
        data-copied={copied}
        aria-label={(copied ? 'Prompt copied for ' : 'Copy prompt for ') + p.title + ' · ' + item.label}
        title="Copy instructions for your coding agent"
        onClick={() => copy(text)}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
        <span aria-live="polite">{copied ? 'Copied!' : 'Copy prompt'}</span>
      </button>
      {manual && <ManualCopy text={text} close={() => setManual(false)} />}
    </>
  )
  if (compact) return button
  return (
    <div className="help-task">
      <div className="prompt-heading">
        <h3>{item.label}</h3>
        {button}
      </div>
      {item.detail && <p>{item.detail}</p>}
      <div className="task-links">
        {item.suggested && <span>CommonJam suggestion</span>}
        {item.noCode && <span className="badge no-code">No code</span>}
        {item.url && (
          <External p={p} role="Offer" url={item.url} className="text-link">
            {/\/issues\/\d+$/.test(item.url) ? 'View issue #' + item.url.split('/').pop() : 'View guide'} ↗
          </External>
        )}
        {item.by && item.by !== p.finder && (
          <span>
            Added by <Person name={item.by} />
          </span>
        )}
        <details>
          <summary>
            View prompt <ChevronDown size={15} />
          </summary>
          <p className="prompt-text">{text}</p>
        </details>
      </div>
    </div>
  )
}

export function AgentPrompt({ p, compact = false }: { p: Project; compact?: boolean }) {
  const items = waysToHelp(p)
  if (!items.length) return null
  if (compact) return <Task p={p} compact item={items[0]} />
  return (
    <section className="agent-instructions" id="help" tabIndex={-1}>
      <h2>Ways to help</h2>
      <p>Pick a task to try yourself or copy a prompt for your coding agent.</p>
      {items.map((item) => (
        <Task key={item.text} p={p} item={item} compact={false} />
      ))}
    </section>
  )
}
