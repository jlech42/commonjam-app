import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Mail } from 'lucide-react'
import type { Action } from '@/lib/jam'
import { useJam } from './context'

export function Auth({ reason, done, token }: { token?: string; reason?: string; done: () => void }) {
  const {
    snapshot: { local, member, trial, beta, live, linkOnly, github },
    send,
  } = useJam()
  const [email, setEmail] = useState('')
  const [handle, setHandle] = useState('')
  const [asked, setAsked] = useState(false)
  const [pass, setPass] = useState('')
  const [code, setCode] = useState('')
  const [signup, setSignup] = useState('')
  const [error, setError] = useState('')
  const [busy, working] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const cancel = useRef<(() => void) | null>(null)
  useEffect(() => () => cancel.current?.(), [])

  async function submit(action: Action) {
    if (busy) return
    working(true)
    setError('')
    try {
      const result = await send(action)
      if (action.type === 'email') {
        setAsked(true)
        setPass(result.loginCode || '')
        setCode('')
      } else if (result.signup) {
        setSignup(result.signup)
        setCode('')
        setPass('')
      } else if (result.member) done()
      else setError('Start again to finish signing in.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      working(false)
    }
  }

  // Leave the original tab in place, including any unsent submission and the
  // action the member was taking. GitHub never gets a reference to that tab.
  async function continueWithGithub() {
    setError('')
    const popup =
      typeof BroadcastChannel !== 'undefined' &&
      window.open('about:blank', '_blank', 'popup,width=600,height=750')
    if (!popup) {
      setError('Allow pop-ups for CommonJam to use GitHub, or continue with email.')
      return
    }
    popup.opener = null
    setWaiting(true)
    let channel: BroadcastChannel | undefined
    const timer = window.setTimeout(() => {
      stop()
      setError('GitHub sign-in expired. Try again or use email.')
    }, 600000)
    function stop() {
      window.clearTimeout(timer)
      channel?.close()
      if (popup) popup.close()
      cancel.current = null
      setWaiting(false)
    }
    cancel.current = stop
    try {
      const { githubUrl } = await send({ type: 'github-start' })
      if (cancel.current !== stop) return
      const url = githubUrl ? new URL(githubUrl) : null
      const state = url?.searchParams.get('state')
      if (url?.origin !== 'https://github.com' || !state) throw new Error('Try signing in with email.')
      channel = new BroadcastChannel('cj-github-' + state)
      channel.onmessage = ({ data }) => {
        stop()
        if (data?.code) void submit({ type: 'github-login', state, code: data.code })
        else setError('GitHub sign-in was canceled. Try again or use email.')
      }
      popup.location.replace(url.href)
    } catch (e) {
      stop()
      setError((e as Error).message)
    }
  }

  const switching = (local || trial) && member
  const invitation = beta && (token !== undefined || linkOnly)
  const start = !asked && !signup && !waiting && !invitation
  function restart() {
    setAsked(false)
    setSignup('')
    setHandle('')
    setCode('')
    setError('')
  }
  return (
    <div className="panel auth-panel">
      <Image unoptimized src="/art/lookout-primary.svg" width={52} height={42} alt="" />
      <h2 id="panel-title">
        {switching
          ? 'Switch demo role'
          : invitation
            ? token
              ? 'Welcome to the private beta.'
              : 'Join the private beta.'
            : signup
              ? 'Choose a username.'
              : asked
                ? 'Check your email.'
                : waiting
                  ? 'Continue on GitHub.'
                  : reason
                    ? 'Sign in to ' + reason + '.'
                    : 'Sign in to CommonJam.'}
      </h2>
      {invitation ? (
        <>
          {token ? (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault()
                void submit({ type: 'redeem', token, handle })
              }}
            >
              <p>
                {member ? 'Continuing will switch accounts. ' : ''}This invitation works once. You’ll stay
                signed in on this device for up to 14 days.
              </p>
              <label>
                Public handle <small>Optional for new accounts</small>
                <input
                  value={handle}
                  maxLength={40}
                  autoComplete="username"
                  placeholder="e.g. studio_moss"
                  onChange={(e) => setHandle(e.target.value.replace(/^@/, ''))}
                />
              </label>
              <button className="solid" disabled={busy}>
                {busy ? 'One moment…' : 'Accept invitation'}
              </button>
            </form>
          ) : (
            <p>You can browse freely. To participate, open your personal invitation on this device.</p>
          )}
          <p>
            Need a new link?{' '}
            <a className="text-link" href="mailto:hello@commonjam.com?subject=Beta%20access">
              Email CommonJam
            </a>
          </p>
        </>
      ) : waiting ? (
        <>
          <p>Finish signing in on GitHub. You’ll return here automatically.</p>
          <button className="outline" onClick={() => cancel.current?.()}>
            Back to sign in
          </button>
        </>
      ) : signup ? (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault()
            void submit({ type: 'finish-signup', signup, handle })
          }}
        >
          <p>This is how you’ll appear on CommonJam. You can also let us pick a name for you.</p>
          <label>
            Public username
            <input
              key="handle"
              autoFocus
              value={handle}
              maxLength={40}
              required
              autoComplete="username"
              placeholder="e.g. studio_moss"
              onChange={(e) => setHandle(e.target.value.replace(/^@/, ''))}
            />
          </label>
          <button className="solid" disabled={busy}>
            {busy ? 'One moment…' : 'Continue'}
          </button>
          <button
            className="text-link"
            type="button"
            disabled={busy}
            onClick={() => submit({ type: 'finish-signup', signup })}
          >
            Pick one for me
          </button>
          {error && (
            <button className="text-link" type="button" onClick={restart}>
              Start again
            </button>
          )}
        </form>
      ) : asked ? (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault()
            void submit({ type: 'login', email, code, onboard: true })
          }}
        >
          <p>
            {pass
              ? 'Local preview for '
              : beta
                ? 'If you’re invited, check your inbox at '
                : 'We sent a code to '}
            <b>{email}</b>. It expires in 10 minutes.
          </p>
          {pass && (
            <button type="button" className="code-hint" onClick={() => setCode(pass)}>
              Use local code <b>{pass}</b> <ArrowRight size={16} />
            </button>
          )}
          <label>
            Six-digit code
            <input
              key="code"
              autoFocus
              className="auth-code"
              type="text"
              autoComplete="one-time-code"
              inputMode="numeric"
              required
              pattern="[0-9]{6}"
              value={code}
              placeholder="000000"
              maxLength={6}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <button disabled={busy} className="solid">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <button type="button" className="text-link" disabled={busy} onClick={restart}>
            Change email or get a new code
          </button>
        </form>
      ) : trial ? (
        <p>Choose a demo role. Changes stay in this browser. Use sample details only.</p>
      ) : (
        !switching && (
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault()
              void submit({ type: 'email', email })
            }}
          >
            {github ? (
              <>
                <button
                  type="button"
                  className="solid auth-github"
                  data-focus
                  disabled={busy}
                  onClick={continueWithGithub}
                >
                  <Image unoptimized src="/art/github-mark.svg" alt="" width={21} height={21} />
                  Continue with GitHub
                </button>
                <p className="auth-hint">
                  GitHub uses your primary email. If you joined with a different address, enter it below.
                </p>
                <div className="auth-or">or</div>
              </>
            ) : (
              <p>
                {local
                  ? 'Use a local code or try a demo account below. No email will be sent.'
                  : beta
                    ? 'Use the address on your private beta invitation. We’ll send you a one-time code.'
                    : 'We’ll email you a one-time code. New here? This creates your account, too.'}
              </p>
            )}
            <label>
              Email address
              <input
                key="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button disabled={busy} className={github ? 'outline' : 'solid'}>
              <Mail size={18} />{' '}
              {busy
                ? 'Sending…'
                : local
                  ? 'Get local code'
                  : github
                    ? 'Continue with email'
                    : 'Email me a code'}
            </button>
          </form>
        )
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {live && start && (
        <p className="quiet auth-terms">
          By continuing, you accept the{' '}
          <a href="/terms" target="_blank">
            terms
          </a>{' '}
          and{' '}
          <a href="/privacy" target="_blank">
            privacy notice
          </a>
          .
        </p>
      )}
      {(local || trial) && start && (
        <section className="demo-roles">
          <h3 className="eyebrow">{trial ? 'Try CommonJam' : 'Local demo accounts'}</h3>
          {(['reader', 'maker', 'reviewer'] as const).map((as, i) => (
            <button disabled={busy} key={as} onClick={() => submit({ type: 'demo', as })}>
              <span>{['Reader', 'Maker', 'Reviewer'][i]}</span>
              <small>
                {
                  [
                    'Explore and share a find',
                    trial ? 'Submit your work' : 'Manage Penn Station',
                    'Review submissions',
                  ][i]
                }
              </small>
              <ArrowRight size={17} />
            </button>
          ))}
        </section>
      )}
    </div>
  )
}
