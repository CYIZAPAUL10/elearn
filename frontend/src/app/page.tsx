import { ArrowRight, Award, Captions, Ear, Keyboard, Type } from "lucide-react";
import Link from "next/link";
import PublicCourseCard from "@/components/learner/PublicCourseCard";
import grid from "@/components/ui/CardGrid.module.css";
import Icon from "@/components/ui/Icon";
import { getFeaturedCourses } from "@/lib/public-courses";
import { getCurrentUser } from "@/lib/session";
import styles from "./home.module.css";

const WORKS_WITH = [
  { icon: Ear, label: "Screen readers" },
  { icon: Keyboard, label: "Keyboard only" },
  { icon: Captions, label: "Video captions" },
  { icon: Type, label: "Large text" },
];

export default async function HomePage() {
  const [user, featured] = await Promise.all([getCurrentUser(), getFeaturedCourses()]);
  return (
    <div className="page-wide">
      <section className={styles.hero} aria-labelledby="home-heading">
        <div className={styles.intro}>
          <p className={styles.eyebrow}>RATA Academy</p>
          <h1 id="home-heading" className={styles.title}>
            Learn new skills, on your own terms
          </h1>
          <p className={styles.lead}>
            Free online courses from Rwanda Assistive Technology Access, built so every learner can take part.
          </p>
          <div className={styles.actions}>
            {user ? (
              <>
                <Link className={styles.primary} href="/dashboard">
                  Go to your dashboard
                  <Icon icon={ArrowRight} />
                </Link>
                <Link className={styles.secondary} href="/catalog">
                  Explore courses
                </Link>
              </>
            ) : (
              <>
                <Link className={styles.primary} href="/catalog">
                  Explore courses
                  <Icon icon={ArrowRight} />
                </Link>
                <Link className={styles.secondary} href="/register">
                  Create an account
                </Link>
              </>
            )}
          </div>
          <h2 id="works-heading" className={styles.worksHead}>
            Made to work with
          </h2>
          <ul className={styles.works} aria-labelledby="works-heading">
            {WORKS_WITH.map((w) => (
              <li key={w.label}>
                <Icon icon={w.icon} />
                {w.label}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.picture}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.photo}
            src="/hero-learning.webp"
            alt="A person wearing dark glasses and an earpiece puts together a small electronic device beside an open laptop."
            width={1200}
            height={900}
            fetchPriority="high"
          />
          <p className={`${styles.note} ${styles.noteTop}`}>
            <Icon icon={Type} />
            Your text size, your colours
          </p>
          <p className={`${styles.note} ${styles.noteBottom}`}>
            <Icon icon={Award} />
            A certificate when you finish
          </p>
        </div>
      </section>
      {featured.length > 0 ? (
        <section aria-labelledby="featured-heading" className={styles.featured}>
          <div className={styles.featuredHead}>
            <h2 id="featured-heading">Featured courses</h2>
            <Link className={styles.seeAll} href="/catalog">
              See all courses
              <Icon icon={ArrowRight} />
            </Link>
          </div>
          <ul className={grid.grid}>
            {featured.map((c) => (
              <PublicCourseCard key={c.id} course={c} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
