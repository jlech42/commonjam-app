import { FeedLink, InfoPage, infoMetadata } from '@/components/info-page'
import { contactEmail, sourceRepository } from '@/lib/jam'

const intro = 'Find something you want to show a friend. See who made it, try it out and decide whether you’d like to pitch in.'
export const metadata = infoMetadata('Guide', intro)

const mail = <a href={'mailto:' + contactEmail}>{contactEmail}</a>

export default function Guide() {
  return (
    <InfoPage
      title="Guide"
      intro={intro}
      sections={[
        {
          id: 'participate',
          title: 'Discover projects',
          body: (
            <>
              <p>
                Open a project in <FeedLink href="/">Discover</FeedLink> to meet its maker, try a demo or
                look through the code. You can browse and share links without an account. A project can
                stay in Discover even when the maker isn’t asking for help.
              </p>
              <p>
                <strong>Popular</strong> shows the most GitHub stars first. <strong>Newest</strong> goes by
                the date the repository was created. <strong>Trending</strong> shows which projects gained
                the most stars over the past seven days. Nobody can pay for a higher spot.
              </p>
            </>
          ),
        },
        {
          id: 'contribute',
          title: 'Find a way to help',
          body: (
            <>
              <p>
                In <FeedLink href="/?help=1">Contribute</FeedLink>, requests from makers come first. Choose
                {' '}<FeedLink href="/?help=1&nocode=1">No code</FeedLink> to find tasks like testing a lab with
                just a keyboard or checking a growing guide for a crop you know.
              </p>
              <p>
                Open a task to see what you need, the steps and where to send your work. Check the
                source, too. A project’s guide might explain how to contribute, while a GitHub issue
                might already have a volunteer. You’ll need a GitHub account to reply there.
              </p>
              <p>
                We check GitHub regularly for closed issues, assignments and pull requests that cover
                the work. Check the latest comments before you start. If we offer a prompt for a coding
                assistant, you can skip it and follow the original instructions.
              </p>
            </>
          ),
        },
        {
          id: 'share',
          title: 'Share a project',
          body: (
            <>
              <p>
                Made something? Tell us what you’d like someone to try first. If AI helped you make
                it, you’re welcome to tell that story too. Sharing someone else’s work? Tell us what
                caught your eye and give the maker credit.
              </p>
              <p>
                Choose <strong>Share a project</strong> and paste the public GitHub repository link.
                Include the maker’s contribution guide if there is one. Reviewers check the credit,
                license and what it covers. We check AI-assisted descriptions against the original
                sources before publishing.
              </p>
              <p>
                Sign in to submit, then check <strong>My submissions</strong> for a decision or a
                question from a reviewer. A public credit doesn’t give anyone editing access.
              </p>
            </>
          ),
        },
        {
          id: 'account',
          title: 'Sign in',
          body: (
            <p>
              Use the same email each time. If you sign in with GitHub, we use your verified primary
              email. If you request an email code, enter it in the same browser within 10 minutes.
              When you join, choose a public username or let us pick one for you.
            </p>
          ),
        },
        {
          id: 'check',
          title: 'Check a listing',
          body: (
            <>
              <p>
                Pick a project you know. Under <strong>Sources</strong>, open its repository and license.
                Compare the maker’s name with the original credits. Does the license cover the code,
                artwork or both?
              </p>
              <p>
                If there’s a task, follow the link to the original instructions. Is the work still
                needed? For a <strong>No code</strong> task, could you send a useful result without
                writing code?
              </p>
              <p>
                Choose <strong>Report a problem</strong> on the project page or email {mail}.
                Include the project link, what you checked and when. Tell us if you’d like a public
                credit for the fix.
              </p>
            </>
          ),
        },
        ...(sourceRepository ? [
          {
            id: 'build',
            title: 'Help build CommonJam',
            body: (
              <>
                <p>
                  Try finding a task on a phone, check a maker’s credit or improve the code.
                  The <a href={sourceRepository + '/blob/main/CONTRIBUTING.md'}>contribution guide</a> explains
                  how to share what you learned, including by email.
                </p>
                <p>
                  Read the <a href={sourceRepository}>source code</a>, see
                  our <a href={sourceRepository + '/blob/main/GOVERNANCE.md'}>selection and moderation rules</a> or
                  pick an <a href={sourceRepository + '/issues'}>open task</a>.
                  CommonJam follows the same ranking rules as other projects.
                </p>
                <p>
                  <a href={sourceRepository + '/blob/main/VERIFY.md'}>Check the rankings</a> yourself,
                  see <a href={sourceRepository + '/blob/main/CHANGELOG.md'}>what changed</a> and
                  meet the <a href={sourceRepository + '/blob/main/CONTRIBUTORS.md'}>contributors</a>.
                </p>
              </>
            ),
          },
        ] : []),
        {
          id: 'community',
          title: 'Community guidelines',
          body: (
            <>
              <p>
                Tell the maker what you tried, where you got stuck or what surprised you. Keep criticism
                focused on the work. Avoid harassment, spam and misleading links.
              </p>
              <p>
                Credit people by the names they use. Ask before sharing someone’s story. Check the
                license before reusing code, images or data and respect the maker’s terms.
              </p>
              <p>
                Reviewers can correct credits, merge duplicate listings, hide unsafe links and
                pause maker access during disputes.
              </p>
            </>
          ),
        },
        {
          id: 'contact',
          title: 'Reports & removal',
          body: (
            <p>
              Choose <strong>Report or appeal</strong> from the menu or email {mail}. You can report a
              harmful link, correct a credit or ask us to change a request or take down your work.
              Include the page and what should change. For an appeal, include the original decision
              and any new evidence. You can report a problem without signing in.
            </p>
          ),
        },
      ]}
    />
  )
}
