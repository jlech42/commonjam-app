import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'
import { contactEmail } from '@/lib/jam'
import styles from '@/components/info-page.module.css'

export const metadata = {
  title: 'Beta guide & privacy · CommonJam',
  description: 'How to participate, what people can see, and how to report a problem on CommonJam.',
  robots: { index: false, follow: false },
}

export default function BetaGuide() {
  return (
    <>
      <header className={styles.header}>
        <div className={styles.wrap}>
          <Image unoptimized src="/art/signature-primary.svg" alt="CommonJam" width={182} height={25} />
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Load the feed with fresh session state. */}
          <a href="/" className="plain">
            <ArrowLeft aria-hidden size={17} /> Projects
          </a>
        </div>
      </header>
      <main className={styles.wrap}>
        <div className={styles.intro}>
          <h1>Beta guide</h1>
          <p>Anyone can browse CommonJam. You need an invitation to vote, save, follow, comment or share a find.</p>
        </div>
        <div className={styles.body}>
          <nav aria-label="On this page">
            <a href="#participate">Taking part</a>
            <a href="#community">Community guidelines</a>
            <a href="#privacy">Privacy &amp; cookies</a>
            <a href="#contact">Reports &amp; removal</a>
          </nav>
          <div className={styles.copy}>
            <section id="participate">
              <h2>Taking part</h2>
              <p>
                Use your personal invitation link once, or enter an emailed sign-in code in the browser that
                requested it. Keep both private. Choose a handle you’re comfortable sharing publicly.
              </p>
              <p>
                Browse by topic or find a project that welcomes contributions. To suggest a project, share
                its public repository, credit the maker and explain what makes it interesting.
              </p>
            </section>
            <section id="community">
              <h2>Community guidelines</h2>
              <p>
                Tell the maker what you tried, where you got stuck or what surprised you. Keep criticism
                focused on the work. Avoid harassment, spam, coordinated voting and misleading links.
              </p>
              <p>
                Claim only work you control. A public link or code repository doesn’t grant permission to
                reuse someone’s work. Check the license and respect the maker’s terms.
              </p>
              <p>
                Reviewers can correct credits, merge duplicate listings, hide unsafe links, remove comments
                and pause maker access during disputes.
              </p>
            </section>
            <section id="privacy">
              <h2>Privacy &amp; cookies</h2>
              <p>
                <strong>Public.</strong> Comments appear with your handle when you post. Reviewers check
                submissions before publication. Approved descriptions, links, credits, updates and requests
                can appear publicly. Project links take you to other sites with their own privacy practices.
              </p>
              <p>
                <strong>Private.</strong> We store your email for account access. Other readers can’t see
                it, your saved projects, which projects you follow or how you voted. You and the review team can see
                your pending submissions, reports, claim evidence and decision notes. Leave out credentials
                and personal contact details.
              </p>
              <p>
                <strong>Sign-in.</strong> Cloudflare hosts the site and database. Sign-in cookies last up to
                14 days. Sign out on shared devices. We use your IP address to limit repeated requests.
              </p>
              <p>
                <strong>Analytics.</strong> To learn whether people return to discover more projects, we
                record actions such as views, outbound clicks, saves and review outcomes. Events include
                a time, project ID when relevant, page type, referral category and coded visitor and session
                IDs. We exclude email addresses, message text and submitted URLs from these events.
              </p>
              <p>
                Visit and referral cookies last 30 minutes. A signed-out browser ID cookie lasts up to
                90 days. We skip these analytics when your browser sends Do Not Track or Global Privacy Control.
              </p>
            </section>
            <section id="contact">
              <h2>Reports &amp; removal</h2>
              <p>
                Signed in? Choose <strong>Report or appeal</strong> from the account menu. Anyone can
                email <a href={'mailto:' + contactEmail}>{contactEmail}</a> about a harmful link, incorrect
                credit, removal request, appeal or account data. Include the relevant page and what you’d
                like us to review.
              </p>
            </section>
          </div>
        </div>
      </main>
    </>
  )
}
