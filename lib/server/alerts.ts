import { siteOrigin } from '@/lib/jam'
import { throttle } from './accounts'
import { deliver, mailConfigured } from './mail'
import type { State } from './model'
import type { Store } from './store'

export function pending(s: State) {
  return s.receipts.filter((r) => r.status === 'pending').length
}

// Tell reviewers that the queue has work. The first item in an empty queue
// always sends. While others wait, a reminder goes out at most every six hours,
// so a flood of submissions can't use up the sign-in email allowance.
export async function alertReviewers(store: Store, before: number, after: number) {
  const { env } = store
  const to = [...new Set((env.JAM_REVIEWERS ?? '').split(',').map((v) => v.trim()).filter(Boolean))]
  if (after <= before || !to.length || !mailConfigured(env)) return
  try {
    if (before) await throttle(store, 'review-alert', 1, 6 * 3600_000)
  } catch {
    return
  }
  const origin = siteOrigin({ beta: store.scope === 'beta', live: env.JAM_LIVE === '1' })
  if (!origin) return
  // Submitted text and handles stay in the queue. They can contain private evidence.
  await deliver(env, 'review', {
    to,
    subject: after === 1 ? 'CommonJam: 1 item to review' : 'CommonJam: ' + after + ' items to review',
    text: 'Something new is waiting in the review queue.\n\nOpen it here: ' + origin + '/review\n',
  }).catch(() => console.error('CommonJam review alert failed'))
}
