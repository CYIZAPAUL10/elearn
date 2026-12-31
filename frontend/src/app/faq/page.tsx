import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import Breadcrumb from "@/components/learner/Breadcrumb";
import Icon from "@/components/ui/Icon";
import styles from "./faq.module.css";

export const metadata: Metadata = {
  title: "Frequently asked questions",
  description: "Answers about accounts, courses, quizzes, certificates and accessibility at RATA Academy.",
};

type Group = { id: string; title: string; items: Array<{ q: string; a: ReactNode }> };

// To change an answer, edit the text here. Keep each one short and true.
const GROUPS: Group[] = [
  {
    id: "start",
    title: "Getting started",
    items: [
      {
        q: "Are the courses free?",
        a: <p>Yes. You create a free account, choose a course and enrol yourself.</p>,
      },
      {
        q: "How do I start a course?",
        a: (
          <p>
            <Link href="/register">Create an account</Link>, open the <Link href="/catalog">course list</Link>, choose a
            course and press &ldquo;Enrol in this course&rdquo;. It then appears on your dashboard.
          </p>
        ),
      },
      {
        q: "Can I register without an email address?",
        a: <p>Yes. Leave the email box empty and choose a username. You can also use a Google account.</p>,
      },
      {
        q: "I forgot my password. What can I do?",
        a: (
          <p>
            Open <Link href="/forgot-password">Forgot your password?</Link> and we will email you a link. If your account
            has no email address, ask an admin at RATA for a reset code. Both work once and expire after 1 hour.
          </p>
        ),
      },
    ],
  },
  {
    id: "access",
    title: "Accessibility",
    items: [
      {
        q: "Can I make the text bigger or change the colours?",
        a: (
          <p>
            Yes. Open <Link href="/preferences">Display settings</Link>. You can choose the text size, font, spacing,
            reading width, and a light, dark or high contrast theme. You do not need an account.
          </p>
        ),
      },
      {
        q: "Can I use a keyboard or a screen reader?",
        a: (
          <p>
            Yes. The pages are built to work with a keyboard alone and with screen readers. If something does not work
            for you, please tell us.
          </p>
        ),
      },
      {
        q: "How do I report an accessibility problem?",
        a: (
          <p>
            Write to <a href="mailto:accessibility@rata.rw">accessibility@rata.rw</a>. Tell us which page you were on and
            what happened. If you can, name the device and assistive technology you use.
          </p>
        ),
      },
    ],
  },
  {
    id: "learning",
    title: "Lessons and quizzes",
    items: [
      {
        q: "Can I stop and continue later?",
        a: <p>Yes. Your progress is saved. Press &ldquo;Continue learning&rdquo; on your dashboard to go on.</p>,
      },
      {
        q: "Can I repeat a lesson?",
        a: <p>Yes. You can open a lesson again at any time, even after you complete it.</p>,
      },
      {
        q: "What if I need more time in a quiz?",
        a: (
          <p>
            Some quizzes have a time limit. Press &ldquo;Request more time&rdquo; before it ends and your time is
            doubled. You do not need anyone&rsquo;s approval.
          </p>
        ),
      },
      {
        q: "Can I take a quiz again?",
        a: <p>It depends on the quiz. The quiz page shows how many attempts you have before you start.</p>,
      },
    ],
  },
  {
    id: "certificates",
    title: "Certificates and your data",
    items: [
      {
        q: "How do I get a certificate?",
        a: (
          <p>
            Complete every required lesson and quiz in a course that gives a certificate. It then appears under
            &ldquo;Your certificates&rdquo;, where you can download it as a PDF.
          </p>
        ),
      },
      {
        q: "How can someone check that my certificate is real?",
        a: (
          <p>
            Each certificate has its own checking address that you can share. It shows only your name, the course, the
            organisation and the date. You can turn it off at any time.
          </p>
        ),
      },
      {
        q: "Can I get a copy of my data or delete my account?",
        a: (
          <p>
            Yes. Both are on the &ldquo;Your account&rdquo; page after you sign in. Instructors and admins need another
            admin to delete their account.
          </p>
        ),
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <div className="page-wide">
      <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Frequently asked questions" }]} />
      <h1 className={styles.title}>Frequently asked questions</h1>
      <p className={styles.lead}>Choose a question to open its answer.</p>
      <div className={styles.groups}>
        {GROUPS.map((g) => (
          <section key={g.id} className={styles.group} aria-labelledby={`faq-${g.id}`}>
            <h2 id={`faq-${g.id}`}>{g.title}</h2>
            {g.items.map((i) => (
              <details key={i.q} className={styles.item}>
                <summary className={styles.question}>
                  <h3>{i.q}</h3>
                  <Icon icon={ChevronDown} />
                </summary>
                <div className={styles.answer}>{i.a}</div>
              </details>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
