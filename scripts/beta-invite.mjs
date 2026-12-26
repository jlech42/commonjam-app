import { createHash, randomBytes } from 'node:crypto'

export function grant(email, staff = false, now = Date.now()) {
  email = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw Error('Invalid address')
  const token = randomBytes(32).toString('hex')
  const digest = createHash('sha256').update(token).digest('hex')
  const expires = now + 24 * 3600_000
  const queries = [
    { sql: "DELETE FROM jam_invites WHERE scope='beta' AND email=?", params: [email] },
    {
      sql: "INSERT INTO jam_invites(scope, digest, email, staff, expires) VALUES('beta',?,?,?,?)",
      params: [digest, email, Number(staff), expires],
    },
  ]
  const link = 'https://beta.commonjam.com/#invite=' + token
  return { link, digest, queries, expires }
}
