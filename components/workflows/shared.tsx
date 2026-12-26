import { createContext, useContext, useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode, FormEvent, InputHTMLAttributes } from 'react'
import { ArrowLeft, ArrowUpRight, Check, Link2, TriangleAlert } from 'lucide-react'
import { contactEmail, projectPath, type Action, type Project, type Proposal, type Receipt, type Snapshot } from '@/lib/jam'
import { normalizeUrl } from '@/lib/url'

export type Workflow = {
  kind: 'submit' | 'source' | 'correction' | 'claim' | 'report' | 'manage' | 'submissions' | 'review'
  project?: string
  comment?: string
  url?: string
  revises?: string
  appeal?: string
}
export type Props = {
  flow: Workflow
  snapshot: Snapshot
  send: (a: Action) => Promise<Snapshot>
  auth: (resume: () => void) => void
  go: (href: string) => void
  open: (flow: Workflow) => void
  close: () => void
  toast: (s: string) => void
}
export type Kind<K extends Proposal['kind']> = Extract<Proposal, { kind: K }>
export const Context = createContext<
  | (Props & {
      submit: (data: Proposal) => void
      revision?: Receipt
      busy: boolean
      error: string
      clear: () => void
      closeInvite: (project: string, invitation: string, outcome: string) => void
    })
  | null
>(null)
export function useFlow() {
  const data = useContext(Context)
  if (!data) throw new Error('Workflow provider missing')
  return data
}

export function shortDate(ms: number) {
  return new Date(ms).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })
}
export function dateTime(ms: number) {
  return new Date(ms).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })
}

export function Heading({
  label,
  children,
  intro,
}: {
  label: string
  children: ReactNode
  intro?: ReactNode
}) {
  const { revision } = useFlow()
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const el = heading.current
    if (!el) return
    const dialog = el.closest('dialog')
    el.focus({ preventScroll: true })
    if (dialog) dialog.scrollTop = 0
  }, [label, children])
  return (
    <header className="wf-head">
      <p className="wf-label">{label}</p>
      <h2 ref={heading} tabIndex={-1} id="wf-title">
        {children}
      </h2>
      {intro && <p>{intro}</p>}
      {revision && (
        <div className="wf-note">
          <b>Reviewer’s note</b>
          <p>{revision.note}</p>
        </div>
      )}
    </header>
  )
}

export function Form({
  children,
  submit,
  className = '',
}: {
  children: ReactNode
  submit: () => void
  className?: string
}) {
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    for (const el of Array.from(
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea')
    )) {
      if (el.disabled || el.readOnly) continue
      if (el.required && !el.value.trim()) {
        el.setCustomValidity('Please fill in this field.')
        el.reportValidity()
        return
      }
      if (el.hasAttribute('data-url') && el.value && !normalizeUrl(el.value)) {
        el.setCustomValidity(
          'Enter a public HTTPS link with a domain name. Local addresses and sign-in details are private.'
        )
        el.reportValidity()
        return
      }
    }
    submit()
  }
  return (
    <form
      onSubmit={handle}
      className={'wf-stack ' + className}
      onInput={(e) => {
        const field = e.target
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
          field.setCustomValidity('')
      }}
    >
      {children}
    </form>
  )
}

type CommonField = {
  label: string
  value: string
  onChange: (value: string) => void
  optional?: boolean
  hint?: string
  placeholder?: string
  max?: number
  disabled?: boolean
}

export function Field({
  label,
  value,
  onChange,
  max,
  optional,
  hint,
  placeholder,
  disabled,
  rows,
  type,
  ...rest
}: CommonField & {
  rows?: number
  type?: 'url' | 'text' | 'search'
  pattern?: string
  title?: string
  autoComplete?: string
  name?: string
}) {
  const id = useId()
  const props = {
    id,
    value,
    placeholder,
    disabled,
    required: !optional,
    maxLength: max || (type === 'url' ? 2000 : 1600),
    'aria-describedby': hint ? id + '-note' : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
  }
  const link: InputHTMLAttributes<HTMLInputElement> =
    type === 'url'
      ? {
          autoCapitalize: 'none',
          spellCheck: false,
          autoComplete: 'off',
          inputMode: 'url',
        }
      : {}
  const field = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    field.current?.setCustomValidity('')
  }, [value])
  return (
    <div className="wf-field">
      <label htmlFor={id}>
        {label}
        {optional && <span> Optional</span>}
      </label>
      {rows ? (
        <textarea {...props} rows={rows} name={rest.name} />
      ) : (
        <input
          ref={field}
          {...props}
          {...link}
          {...rest}
          type={type === 'search' ? 'search' : 'text'}
          data-url={type === 'url' ? '' : undefined}
        />
      )}
      {hint && (
        <p id={id + '-note'} className="wf-fine">
          {hint}
        </p>
      )}
    </div>
  )
}

export function Options<T extends string>({
  label,
  value,
  onChange,
  items,
  placeholder,
  disabled,
  hint,
}: {
  label: string
  value: T | ''
  onChange: (v: T) => void
  items: readonly T[]
  placeholder?: string
  disabled?: boolean
  hint?: string
}) {
  const id = useId()
  return (
    <div className="wf-field">
      <label htmlFor={id}>{label}</label>
      <select
        data-focus
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        required
        disabled={disabled}
        aria-describedby={hint ? id + '-note' : undefined}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {items.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      {hint && (
        <p id={id + '-note'} className="wf-fine">
          {hint}
        </p>
      )}
    </div>
  )
}

export function CheckBox({
  label,
  checked,
  onChange,
  required,
}: {
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  required?: boolean
}) {
  return (
    <label className="wf-check">
      <input
        type="checkbox"
        required={required}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  )
}

export const makerProps = {
  placeholder: 'Maker’s public handle',
  pattern: '@?[A-Za-z0-9_\\-]{1,40}',
  max: 41,
  autoComplete: 'off',
  title: 'Use up to 40 letters, numbers, underscores or hyphens.',
}
export function handle(raw: string) {
  return raw.trim().replace(/^@/, '')
}

export function BusyError({ error }: { error: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (error) ref.current?.focus()
  }, [error])
  return error ? (
    <div ref={ref} role="alert" tabIndex={-1} className="wf-error">
      <TriangleAlert size={18} />
      {error}
    </div>
  ) : null
}

export function Actions({
  label = 'Send for review',
  back,
  danger,
  disabled,
  children,
}: {
  label?: ReactNode
  back?: () => void
  danger?: boolean
  disabled?: boolean
  children?: ReactNode
}) {
  const { busy, error, clear, snapshot } = useFlow()
  return (
    <div className="wf-stack">
      <BusyError error={error} />
      <div className="wf-actions">
        <button
          type="submit"
          className={'wf-primary' + (danger ? ' danger' : '')}
          disabled={busy || disabled || snapshot.readOnly}
        >
          {busy ? 'Saving…' : label}
        </button>
        {back && (
          <button
            type="button"
            className="wf-link"
            disabled={busy}
            onClick={() => {
              clear()
              back()
            }}
          >
            <ArrowLeft size={17} />
            Back
          </button>
        )}
        {children}
      </div>
    </div>
  )
}

export function ProjectLink({
  project,
  text,
  className = 'wf-link',
}: {
  project: Project
  text?: string
  className?: string
}) {
  const { go } = useFlow()
  const href = projectPath(project.id)
  return (
    <a
      className={className}
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        go(href)
      }}
    >
      {text || project.title}
    </a>
  )
}

export function CheckedLink({ url, onEdit }: { url: string; onEdit?: () => void }) {
  const { busy } = useFlow()
  const safe = normalizeUrl(url)
  const placeholder = safe && /\.(example|test)$/.test(new URL(safe).hostname)
  return (
    <div className="wf-address">
      <Link2 size={17} />
      {safe && !placeholder ? (
        <a href={safe} target="_blank" rel="noopener noreferrer nofollow ugc">
          {safe}
          <ArrowUpRight size={14} />
        </a>
      ) : (
        <span>
          {placeholder ? (
            <>
              {safe.replace(/^https:\/\//, '')}
              <small>Example link</small>
            </>
          ) : (
            url
          )}
        </span>
      )}
      {onEdit && (
        <button type="button" className="wf-link" disabled={busy} onClick={onEdit}>
          Edit
        </button>
      )}
    </div>
  )
}

export function mailto(subject = 'CommonJam', body = '') {
  return (
    'mailto:' + contactEmail + '?subject=' + encodeURIComponent(subject) + (body && '&body=' + encodeURIComponent(body))
  )
}
export function ContactLink({ subject, body }: { subject?: string; body?: string }) {
  return <a className="wf-inline" href={mailto(subject, body)}>{contactEmail}</a>
}

export function Done({ proposal, closed }: { proposal?: Proposal; closed?: boolean }) {
  const { snapshot, go, close } = useFlow()
  const report = proposal?.kind === 'report'
  // Nothing leaves the browser in the hosted trial, so never promise a review.
  const local = snapshot.trial && !closed
  const title = closed
    ? 'Request closed.'
    : local
      ? 'Saved in this browser.'
      : report
        ? 'Report received.'
        : proposal?.kind === 'project'
          ? 'We saved your link.'
          : 'Sent for review.'
  return (
    <div className="wf-stack">
      <div className="wf-success">
        <Check size={26} strokeWidth={3} />
      </div>
      <Heading
        label="CommonJam"
        intro={
          closed
            ? 'The request link still shows its status. The project has left Get involved.'
            : local ? (
              <>
                This is a preview, so nothing was sent to CommonJam. To reach us, email <ContactLink />.
              </>
            ) : report
              ? 'A reviewer will check the evidence. We aim to make a first decision within 24 hours.'
              : proposal?.kind === 'claim'
                ? 'A reviewer will check your public proof before granting editing access.'
                : proposal?.kind === 'source'
                  ? 'A reviewer will check the link. If it’s accepted, you’ll get credit for the source.'
                  : 'A reviewer will check the details and source before making anything public.'
        }
      >
        {title}
      </Heading>
      <div className="wf-actions">
        {snapshot.member && !closed && (
          <button type="button" className="wf-primary" onClick={() => go('/submissions')}>
            My submissions
          </button>
        )}
        <button
          type="button"
          className={snapshot.member && !closed ? 'wf-link' : 'wf-primary'}
          onClick={close}
        >
          Done
        </button>
      </div>
    </div>
  )
}
