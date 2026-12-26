import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Copy } from 'lucide-react'
import type { Project } from '@/lib/jam'
import { jobs, type Job } from '@/lib/how-to-help'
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

function CopyPrompt({ p, job }: { p: Project; job: Job }) {
  const { toast, track } = useJam()
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    track('help', p)
    try {
      await navigator.clipboard.writeText(job.text)
      setCopied(true)
      toast('Prompt copied. Paste it into your coding agent.')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2400)
    } catch {
      setCopied(false)
      setManual(true)
    }
  }
  return (
    <>
      <button type="button" className="solid job-go" onClick={copy}>
        {copied ? <Check size={18} /> : <Copy size={18} />}
        <span aria-live="polite">{copied ? 'Copied!' : 'Copy prompt for your agent'}</span>
      </button>
      {manual && <ManualCopy text={job.text} close={() => setManual(false)} />}
    </>
  )
}

function Finish({ p, job }: { p: Project; job: Job }) {
  const { toast } = useJam()
  const { finish } = job
  if (finish.kind === 'agent') return <CopyPrompt p={p} job={job} />
  const url = finish.url || job.url
  if (!url) return null
  if (finish.kind === 'open')
    return (
      <External p={p} role="Offer" url={url} className="solid job-go">
        {finish.label} <ArrowUpRight size={18} />
      </External>
    )
  const { text } = finish
  // The link opens at once, so copying can't hold it up or get it blocked.
  // The reply stays on the page to copy by hand.
  function copy() {
    const failed = () => toast('Couldn’t copy the reply. Select it on this page instead.')
    if (!navigator.clipboard) return failed()
    navigator.clipboard.writeText(text).then(() => toast('Copied. Paste it on GitHub and fill it in.'), failed)
  }
  return (
    <>
      <pre className="job-reply" tabIndex={0} aria-label="Starter reply">{text}</pre>
      <div className="job-send" onClickCapture={(e) => (e.target as HTMLElement).closest('a') && copy()}>
        <External p={p} role="Offer" url={url} className="solid job-go">
          {finish.label || 'Copy reply and open GitHub'} <ArrowUpRight size={18} />
        </External>
      </div>
    </>
  )
}

function origin(job: Job) {
  if (job.origin === 'issue') return 'Open GitHub issue'
  if (job.origin === 'request') return 'The maker asked for this on GitHub'
  if (job.origin === 'guide') return 'From the project’s contribution guide'
  if (job.origin === 'discussion') return 'From a GitHub discussion'
  if (job.origin === 'roadmap') return 'From the project roadmap'
  return 'From the project README'
}

export function JobBox({ p }: { p: Project }) {
  const [job, ...others] = jobs(p)
  if (!job) return null
  return <section id="help" tabIndex={-1} aria-label="Ways to help">
    <JobDetails p={p} job={job} key={job.url} />
    {others.length > 0 && (
      <div className="job-others">
        <h3>Other ways to help</h3>
        {others.map((item) => (
          <details key={item.url + item.label}>
            <summary>{item.label}</summary>
            <JobDetails p={p} job={item} secondary />
          </details>
        ))}
      </div>
    )}
  </section>
}

function JobDetails({ p, job, secondary = false }: { p: Project; job: Job; secondary?: boolean }) {
  const fromGuide = p.sources.some(s => s.role === 'Contribution guide' && s.url === job.url)
  const checked = job.checked || (fromGuide ? p.guideChecked : p.community?.checked)
  const source = job.url && /\/issues\/\d+$/.test(job.url) ? 'Read the request' : 'Read the guide'
  const finish = job.finish
  const opensSource = finish.kind !== 'agent' && (!finish.url || finish.url === job.url)
  return (
    <section className="job">
      <p className="job-origin">
        {origin(job)}
        {checked && <time dateTime={new Date(checked).toISOString()}>Checked {new Date(checked).toUTCString().slice(5, 22)} UTC</time>}
        {job.noCode && <b className="badge no-code">No code</b>}
      </p>
      {!secondary && <h2>{job.label}</h2>}
      <h3>What you need</h3>
      <ul className="job-needs">
        {job.needs.map((need) => (
          <li key={need}>{need}</li>
        ))}
      </ul>
      <h3>What to do</h3>
      <ol className="job-steps">
        {job.steps.map((step) => {
          const { text, link } = typeof step === 'string' ? { text: step, link: undefined } : step
          return (
            <li key={text}>
              {text}
              {link && (
                <>
                  {' '}
                  <External p={p} url={link[1]} className="text-link">
                    {link[0]} ↗
                  </External>
                </>
              )}
            </li>
          )
        })}
      </ol>
      <Finish p={p} job={job} />
      <div className="job-more">
        {job.url && !opensSource && (
          <External p={p} role="Offer" url={job.url} className="text-link">
            {source} ↗
          </External>
        )}
        {finish.kind === 'agent' && (
          <details>
            <summary>
              See the prompt <ChevronDown size={15} />
            </summary>
            <p className="prompt-text">{job.text}</p>
          </details>
        )}
        {job.by && job.by !== p.finder && (
          <span>
            Added by <Person name={job.by} />
          </span>
        )}
      </div>
    </section>
  )
}
