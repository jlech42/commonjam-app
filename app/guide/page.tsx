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
                <strong>Discover</strong> shows projects by popularity, creation date or recent growth.
                Open a project to learn what it does, try it and explore its ways to help.
                You don’t need a CommonJam account.
              </p>
              <p>
                Choose <strong>Contribute</strong> to start with a task. Maker requests come first,
                followed by guides, public discussions, roadmaps and open GitHub issues.
                Each job links to its source. Reviewers check AI-assisted descriptions before publication. Choose <strong>No code</strong> to find work like testing a keyboard shortcut.
              </p>
              <p>
                We check GitHub regularly and take down a request when it closes, when the maker gives it to someone
                or when an open pull request says it covers the work. Read the comments on GitHub before you start,
                in case someone has already offered.
              </p>
              <p>
                To share a find, paste its public GitHub repository, credit the maker and explain what makes
                it interesting. Include a contribution guide if the maker has one. Reviewers check attribution
                and license scope before publishing.
              </p>
              <p>
                Sign in with GitHub or an email code to share a project. GitHub uses your verified
                primary email. Use the same email every time to keep your projects together. If you request
                a code, enter it in the same browser within 10 minutes. On your first visit, choose a public
                username or let us pick one.
              </p>
              <p>
                Made one of these projects? Email {mail} to correct it, change the job we show or take it down.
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
                On the project page, choose <strong>Report a problem</strong> for a wrong credit, a missing
                link or a request someone has already finished. You can also email {mail}. Include the project link, your evidence and the date.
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
