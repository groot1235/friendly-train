import { DemoAnnouncement } from "@/components/marketing/demo-announcement";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Download, FileSpreadsheet, Link2, MailCheck, Send } from "lucide-react";
import { Navbar } from "@/components/marketing/navbar";
import { LogoMark } from "@/components/brand/logo";
import { ContactForm } from "@/components/marketing/contact-form";
import { ReviewQueueDemo } from "@/components/marketing/review-queue-demo";
import { FaqAccordion } from "@/components/marketing/faq-accordion";
import "./landing.css";

export const metadata = {
  title: "Unscrib — Cold email with proof built in",
  description: "Turn a CSV into cold email drafts. Check sources beside each opener, edit the copy, and push approved leads to Smartlead.",
};

const features = [
  ["Start with your CSV", "Upload your lead list and map the email, company and website columns. Check for duplicates, invalid addresses and excluded domains before you spend anything on research."],
  ["See the source", "Read the public snippet beside each opener. Follow the link to check the original wording. When research comes up empty, start with a simple question."],
  ["Review every draft", "Read all four emails in the sequence. Press E to edit, J to approve or K to skip. Your team decides which leads move forward."],
  ["Push to Smartlead", "Choose a campaign and push approved leads when you’re ready. You can also download the full CSV with drafts, sources and review decisions."],
];

export default function HomePage() {
  return (
    <div className="landing">
      <Navbar />
      <main>
        <section className="intro">
          <div className="hero">
          <div className="pitch" data-enter="">
            <DemoAnnouncement />
            <h1>Personalized cold outreach,<br /><em>with proof you can check.</em></h1>
            <p>Turn your CSV into a cold email campaign. <strong>Unscrib</strong> puts the research beside each draft so you can check the facts, edit the copy and choose which leads go to Smartlead.</p>
            <div className="actions">
              <Button className="primary" nativeButton={false} render={<Link href="/sign-up" />}>Try 50 approvals free <ArrowRight size={16}/></Button>
              <a href="#how-it-works">Explore How It Works</a>
            </div>
          </div>
          <div className="workflow">
            <span>Your outbound workflow</span>
            <ul>
              <li><FileSpreadsheet/>CSV import</li>
              <li><Link2/>Sources</li>
              <li><MailCheck/>Review</li>
              <li><Send/>Smartlead</li>
            </ul>
          </div>
          </div>
        </section>
        <section id="how-it-works" className="wrap features">
          <h2>From a list of leads to a campaign you’ve reviewed.</h2>
          <p className="summary">Bring your own list. Check each opener against its source and decide what goes into your next campaign.</p>
          <div className="ruled feature-grid">
            {features.map(([title, detail]) => (
              <article key={title}><h3>{title}</h3><p>{detail}</p></article>
            ))}
          </div>
        </section>
        <ReviewQueueDemo />
        <section id="pricing" className="wrap split">
          <div>
            <h2>One plan for your team.</h2>
            <p className="summary">$149/month per workspace includes up to 3 team seats and 1,000 approved leads per billing cycle. Rejected and skipped drafts don’t count.</p>
            <Link className="inline-link" href="/pricing">View full pricing <ArrowRight size={15}/></Link>
          </div>
          <div id="faq"><FaqAccordion /></div>
        </section>
        <section id="contact" className="wrap split">
          <div>
            <h2>Questions about your next campaign? Let’s talk.</h2>
            <p className="summary">Ask about importing a list, checking sources or connecting your Smartlead account.</p>
            <div className="contact-info">
              <strong>Direct email</strong> <a href="mailto:support@unscrib.com">support@unscrib.com</a>
              <a href="#faq" className="inline-link">Read common questions <ArrowRight size={15}/></a>
            </div>
          </div>
          <ContactForm />
        </section>
      </main>
      <footer className="closing">
        <div className="wrap">
          <h2>Review your first campaign with Unscrib.</h2>
          <p className="summary">Start with 50 lifetime free approvals per workspace. Check the research and approve the drafts you want to use.</p>
          <Link href="/sign-up" className="blue-button">Try 50 approvals free <ArrowRight size={16}/></Link>
          <div className="foot-links">
            <div>
              <Link href="/" className="wordmark"><LogoMark />Unscrib</Link>
              <p>Review cold email drafts alongside their sources before pushing approved leads to Smartlead.</p>
              <div className="foot-tags">
                <span><ShieldCheck size={14}/> Human approval</span>
                <span><Download size={14}/> Always exportable</span>
              </div>
            </div>
            <div>
              <h3>Explore</h3>
              <a href="#how-it-works">How it works</a>
              <a href="#demo">Review demo</a>
              <Link href="/pricing">Pricing</Link>
              <a href="#contact">Contact us</a>
            </div>
            <div>
              <h3>Trust &amp; legal</h3>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/terms">Terms of service</Link>
              <Link href="/refund">Refund policy</Link>
              <a href="mailto:support@unscrib.com">support@unscrib.com</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}


