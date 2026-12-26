import { InfoPage, infoMetadata } from '@/components/info-page'
import { contactEmail } from '@/lib/jam'

const intro = 'You can browse projects, share links and report a problem without signing in. Here’s what we store and who can see it.'
export const metadata = infoMetadata('Privacy', intro)

const mail = <a href={'mailto:' + contactEmail}>{contactEmail}</a>

export default function Privacy() {
  return (
    <InfoPage
      title="Privacy"
      intro={intro}
      sections={[
        {
          id: 'public',
          title: 'What’s public',
          body: (
            <p>
              Reviewers check submissions before publication. Approved listings can show descriptions,
              links, images, credits, updates and requests. If you share a find or add a source, your
              public username can appear alongside it. Other sites have their own privacy practices.
            </p>
          ),
        },
        {
          id: 'private',
          title: 'What’s private',
          body: (
            <>
              <p>
                We store your email address for account access. It doesn’t appear on your profile.
                Other readers can’t see your pending submissions, reports, proof of ownership or notes
                from reviewers. Keep passwords and private contact details out of anything you send us.
              </p>
              <p>
                Reports go to the review team. If you’re signed in, you can see your submissions,
                reports and decisions in <strong>My submissions</strong>. A report sent while signed
                out won’t appear there.
              </p>
            </>
          ),
        },
        {
          id: 'ideas',
          title: 'Earlier activity',
          body: (
            <p>
              If you previously saved or followed projects, those lists stay private. If you sent
              a private idea, we store it with your username. Only you and the verified maker can
              see it in CommonJam. Deleting either account removes the idea.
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
                We count clicks to projects and repositories in a daily total across the site. We also
                send a page visit count to jlech.com, which Justin Lechner runs along with CommonJam.
                That count doesn’t include the page address or a visitor ID.
              </p>
              <p>
                We don’t set analytics cookies or keep a visitor ID in your browser. We skip both
                counts when your browser sends Do Not Track or Global Privacy Control.
              </p>
              <p>
                Cloudflare may also measure page views and load times through
                {' '}<a href="https://developers.cloudflare.com/web-analytics/">Cloudflare Web Analytics</a>.
              </p>
            </>
          ),
        },
        {
          id: 'providers',
          title: 'Who helps run the site',
          body: (
            <p>
              Cloudflare hosts the site and database. We use Cloudflare Workers AI to draft contribution
              descriptions from short excerpts of public GitHub pages. Reviewers decide what to publish.
              Resend delivers sign-in emails. If you choose GitHub,
              we read your email addresses to find your verified primary address. We use that address for
              your CommonJam account and discard the GitHub access token. We don’t sell your data.
            </p>
          ),
        },
        {
          id: 'deletion',
          title: 'Deleting your data',
          body: (
            <>
              <p>
                Choose <strong>Delete account</strong> in the account menu. This removes your email,
                sign-ins, activity, comments, private ideas, maker updates, requests and pending submissions.
                Reviewers need to contact the site administrator to delete their account.
              </p>
              <p>
                Published projects and sources stay online without your username as their finder or
                source contributor. Maker credits can remain. Database backups can keep deleted data
                for up to 30 days.
              </p>
              <p>
                To get a copy of your data, correct a credit or ask us to remove a listing, email {mail}.
              </p>
            </>
          ),
        },
      ]}
    />
  )
}
