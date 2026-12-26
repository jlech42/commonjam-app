import { InfoPage, infoMetadata } from '@/components/info-page'
import { contactEmail, sourceRepository } from '@/lib/jam'

export const metadata = infoMetadata('Guide', 'How to take part in CommonJam, what we expect and how to report a problem.')

const mail = <a href={'mailto:' + contactEmail}>{contactEmail}</a>

export default function Guide() {
  return (
    <InfoPage
      title="Guide"
      intro="Discover open source projects, contribute to them and share your finds."
      sections={[
        {
          id: 'participate',
          title: 'Taking part',
          body: (
            <>
              <p>
                Browse by topic or search for a project. Share its CommonJam page, copy an agent prompt or visit its repository
                without an account. Choose <strong>Contribute</strong> to find specific tasks and guidance.
              </p>
              <p>
                <strong>Discover</strong> starts with <strong>Popular</strong>, which orders reviewed projects by total GitHub stars. <strong>Newest</strong> uses the date the GitHub
                repository started. Stars count the whole repository, even for a project in a subfolder.
                <strong> Trending</strong> ranks projects by GitHub stars gained over seven days. We check star counts every five minutes.
                Estimates use recent stars that are still present. Shorter comparisons show their start date.
                A rising line indicates a larger gain than the previous week’s.
              </p>
              <p>
                To share a find, paste its public GitHub repository, credit the maker and explain what makes
                it interesting. Include a contribution guide if the maker has one. Reviewers check attribution
                and license scope before publishing.
              </p>
              <p>
                Sign in with GitHub or an email code to submit, save or follow projects. GitHub uses your verified
                primary email. Use the same email every time to keep your projects together. If you request
                a code, enter it in the same browser within 10 minutes. On your first visit, choose a public
                username or let us pick one.
              </p>
              <p>
                Made one of these projects? Choose <strong>Claim</strong> on its page and link to public proof.
                Once a reviewer confirms it, you can post updates, ask for specific help or turn on ideas.
                You can pause new ideas at any time.
              </p>
              <p>
                When you see <strong>What if…</strong>, send a suggestion to the maker. You and the maker
                can find it again under <strong>Projects &amp; ideas</strong> in your account menu.
                The maker can mark it seen or useful. For a specific request, use the response link
                provided by the maker.
              </p>
            </>
          ),
        },
        {
          id: 'check',
          title: 'Check a listing',
          body: (
            <>
              <p>
                Pick a project you know. Under <strong>Sources</strong>, open its repository and license.
                Compare the maker’s name with the original credits. Does the license cover the code, artwork or both?
              </p>
              <p>
                Follow the task to the maker’s instructions. Check whether the work is still needed and whether
                someone has already volunteered. For a <strong>No code</strong> task, could you send back a useful
                result without writing code?
              </p>
              <p>
                On the project page, choose <strong>Suggest a correction</strong> for a credit,{' '}
                <strong>Suggest a source</strong> for a missing link or <strong>Report a problem</strong> for a
                stale request. You can also email {mail}. Include the project link, your evidence and the date.
                Tell us if you’d like a public credit for the fix.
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
                Tell the maker what you tried, where you got stuck or what surprised you. Keep criticism focused
                on the work. Avoid harassment, spam and misleading links.
              </p>
              <p>
                Claim only work you control. A public link or code repository doesn’t grant permission to reuse
                someone’s work. Check the license and respect the maker’s terms.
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
              Choose <strong>Report or appeal</strong> from the menu, or email {mail} about a harmful link,
              incorrect credit, removal request or appeal. Include the relevant page and what you’d like us to
              review. If a listing is about your work and you’d rather it wasn’t here, tell us.
            </p>
          ),
        },
      ]}
    />
  )
}
