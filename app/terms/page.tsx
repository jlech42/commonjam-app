import { InfoPage, infoMetadata } from '@/components/info-page'
import { contactEmail, sourceRepository } from '@/lib/jam'

export const metadata = infoMetadata('Terms', 'The rules for using CommonJam, sharing projects, crediting makers and appealing a decision.')

const mail = <a href={'mailto:' + contactEmail}>{contactEmail}</a>
// eslint-disable-next-line @next/next/no-html-link-for-pages -- These pages live outside the feed router.
const guidelines = <a href="/guide#community">community guidelines</a>

export default function Terms() {
  return (
    <InfoPage
      title="Terms"
      intro="These terms apply when you use CommonJam. If you don’t agree with them, please don’t use the site."
      sections={[
        {
          id: 'account',
          title: 'Your account',
          body: (
            <p>
              You need to be at least 16 to create an account. Use an email address you control and keep your
              sign-in codes to yourself. You can delete your account from the account menu. If you’re a
              reviewer, contact the site administrator for help deleting your account.
            </p>
          ),
        },
        {
          id: 'posts',
          title: 'What you post',
          body: (
            <>
              <p>
                You keep the rights to what you write. You let CommonJam store, display and share it as part of
                running and promoting the site, for as long as it’s posted here. We may edit descriptions and
                credits for accuracy.
              </p>
              <p>
                Post only what you have the right to share. Credit the maker when you share a find.
                Don’t post anything unlawful, harmful, deceptive or abusive, and follow the {guidelines}.
              </p>
            </>
          ),
        },
        {
          id: 'projects',
          title: 'Other people’s projects',
          body: (
            <>
              <p>
                Projects belong to their makers and are hosted on other sites with their own terms.
                Check the license under <strong>Sources</strong> before reusing anything. The license
                for the code may leave out artwork, models or data.
              </p>
              <p>
                A listing doesn’t mean the maker endorses CommonJam or that we’ve checked the project
                is safe or right for you. Open projects at your own risk. If a listing misuses your
                work, email {mail}.
              </p>
            </>
          ),
        },
        ...(sourceRepository ? [
          {
            id: 'source',
            title: 'CommonJam source code',
            body: (
              <p>
                The <a href={sourceRepository}>CommonJam application code</a> is
                available under the GNU Affero General Public License, version 3 only. That license does
                not cover what you post here or other makers’ projects. See the repository for artwork,
                branding and third-party notices.
              </p>
            ),
          },
        ] : []),
        {
          id: 'moderation',
          title: 'Moderation',
          body: (
            <p>
              We can decline, change or remove content, and limit or close accounts that break these terms or
              put others at risk. To appeal, choose <strong>Report or appeal</strong> in the menu or
              email {mail}. Include the decision and what you’d like us to reconsider.
            </p>
          ),
        },
        {
          id: 'service',
          title: 'The service',
          body: (
            <p>
              CommonJam is free and provided as it is. It may change, break or close. As far as the law allows,
              we make no warranties and aren’t liable for losses that come from using the site or the projects
              it links to. Nothing here limits rights you have by law.
            </p>
          ),
        },
        {
          id: 'changes',
          title: 'Changes and contact',
          body: (
            <p>
              We’ll update this page when the terms change, and say so on the site if a change is significant.
              Questions go to {mail}.
            </p>
          ),
        },
      ]}
    />
  )
}
