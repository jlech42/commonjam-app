import { InfoPage, infoMetadata } from '@/components/info-page'
import { contactEmail } from '@/lib/jam'

export const metadata = infoMetadata('Privacy', 'What CommonJam stores, who can see it and how to have it removed.')

const mail = <a href={'mailto:' + contactEmail}>{contactEmail}</a>

export default function Privacy() {
  return (
    <InfoPage
      title="Privacy"
      intro="What we store, who can see it and how to have it removed."
      sections={[
        {
          id: 'public',
          title: 'What’s public',
          body: (
            <p>
              Reviewers check submissions before publication. Approved contributions can show your handle.
              Approved descriptions, links, credits, updates and requests can appear publicly. Project links take
              you to other sites with their own privacy practices.
            </p>
          ),
        },
        {
          id: 'private',
          title: 'What’s private',
          body: (
            <p>
              We store your email address for account access. Other readers can’t see it, your saved projects or
              which projects you follow. You and the review team can see your pending
              submissions, reports, claim evidence and decision notes. Leave out credentials and personal contact
              details.
            </p>
          ),
        },
        {
          id: 'ideas',
          title: 'Private ideas',
          body: (
            <p>
              Makers decide whether to accept ideas. We store the suggestion and your handle, and show
              them only to you and the verified maker. Responses appear in CommonJam. Deleting either
              account removes those ideas. Leave personal or confidential details out of suggestions.
            </p>
          ),
        },
        {
          id: 'cookies',
          title: 'Sign-in and cookies',
          body: (
            <p>
              We set cookies to complete sign-in and keep you signed in for up to 90 days, or 14 days for
              reviewers. Sign out on shared devices. We use your IP address to limit repeated requests.
            </p>
          ),
        },
        {
          id: 'analytics',
          title: 'Analytics',
          body: (
            <>
              <p>
                We don’t use analytics cookies or keep an ID for you in your browser. We count daily project opens in
                aggregate on CommonJam. We also count page visits, without recording who made them or which project was
                open. The page visit count is sent to jlech.com, which is run by the same person as CommonJam. We skip
                both counts when your browser sends Do Not Track or Global Privacy Control.
              </p>
              <p>
                Cloudflare Web Analytics also runs on our pages. It tells us which pages people visit and how quickly
                they load. Cloudflare says it doesn’t use cookies or browser storage, and that it discards your IP
                address without storing it.
              </p>
            </>
          ),
        },
        {
          id: 'providers',
          title: 'Who helps run the site',
          body: (
            <p>
              Cloudflare hosts the site and its database and measures page visits. We use Cloudflare Workers AI to draft contribution descriptions from short excerpts of public GitHub pages. Reviewers decide what to publish. Resend delivers sign-in emails. If you choose GitHub,
              we read your email addresses to find your verified primary address. We use that address for
              your CommonJam account and discard the GitHub access token. We don’t sell your data.
            </p>
          ),
        },
        {
          id: 'deletion',
          title: 'Deleting your data',
          body: (
            <p>
              Choose <strong>Delete account</strong> in the account menu to remove your email address, activity,
              comments and pending submissions. Published listings stay without your handle as their finder.
              Database backups can keep deleted data for up to 30 days. For a copy of your data, a correction or
              anything else, email {mail}.
            </p>
          ),
        },
      ]}
    />
  )
}
