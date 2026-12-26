import { InfoPage, infoMetadata } from '@/components/info-page'
import { contactEmail } from '@/lib/jam'

const intro = 'Anyone can explore projects and share links. You’ll need an invitation to sign in and submit a project during the beta.'
export const metadata = {
  ...infoMetadata('Beta guide & privacy', intro),
  robots: { index: false, follow: false },
}

export default function BetaGuide() {
  return (
    <InfoPage
      beta
      title="Beta guide"
      intro={intro}
      sections={[
        {
          id: 'participate',
          title: 'Taking part',
          body: (
            <>
              <p>
                Find a project in <strong>Discover</strong>, see who made it and try it out.
                If you’d like to help, check the maker’s instructions before you start.
              </p>
              <p>
                Use your personal invitation link once, or enter an emailed sign-in code in the
                browser that requested it. Keep both private. Choose a public username.
              </p>
              <p>
                Choose <strong>Share a project</strong> to show us your own work or a find.
                Link to the original, credit the maker and tell us what caught your eye.
              </p>
            </>
          ),
        },
        {
          id: 'community',
          title: 'Community guidelines',
          body: (
            <>
              <p>
                Tell the maker what you tried and where you got stuck. Keep criticism focused on the
                work. Avoid harassment, spam, coordinated voting and misleading links.
              </p>
              <p>
                Claim only work you control. Check the license before reusing code, images or data.
                Reviewers can correct credits, merge duplicates, hide unsafe links, remove comments
                and pause maker access during disputes.
              </p>
            </>
          ),
        },
        {
          id: 'privacy',
          title: 'Privacy & cookies',
          body: (
            <>
              <p>
                <strong>Public.</strong> Reviewers check submissions before publication. Approved
                descriptions, links, credits, updates and requests can appear publicly. Comments
                appear with your username. Other sites have their own privacy practices.
              </p>
              <p>
                <strong>Private.</strong> We store your email for account access. Other readers can’t
                see it, your saves, follows or votes. You and the review team can see your pending
                submissions, reports, claim evidence and decision notes. Leave out credentials and
                personal contact details.
              </p>
              <p>
                <strong>Sign-in.</strong> Cloudflare hosts the site and database. Sign-in cookies last
                up to 14 days. Sign out on shared devices. We use your IP address to limit repeated requests.
              </p>
              <p>
                <strong>Beta analytics.</strong> To learn whether people return, we record actions such
                as views, outbound clicks, saves and review outcomes. Events include a time, project ID
                when relevant, page type, referral category and coded visitor and session IDs. We exclude
                email addresses, message text and submitted URLs from these events.
              </p>
              <p>
                Visit and referral cookies last 30 minutes. A signed-out browser ID cookie lasts up to
                90 days. We skip these analytics when your browser sends Do Not Track or Global Privacy Control.
              </p>
            </>
          ),
        },
        {
          id: 'contact',
          title: 'Reports & removal',
          body: (
            <p>
              Signed in? Choose <strong>Report or appeal</strong> from the account menu. Anyone can
              email <a href={'mailto:' + contactEmail}>{contactEmail}</a> about a harmful link, incorrect
              credit, removal request, appeal or account data. Include the relevant page and what you’d
              like us to review.
            </p>
          ),
        },
      ]}
    />
  )
}
