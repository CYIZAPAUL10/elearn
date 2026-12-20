import { ArrowRight } from "lucide-react";
import Link from "next/link";
import PublicCourseCard from "@/components/learner/PublicCourseCard";
import grid from "@/components/ui/CardGrid.module.css";
import hero from "@/components/ui/Hero.module.css";
import HeroArt from "@/components/ui/HeroArt";
import Icon from "@/components/ui/Icon";
import { getFeaturedCourses } from "@/lib/public-courses";
import { getCurrentUser } from "@/lib/session";
import styles from "./home.module.css";
export default async function HomePage() {
  const [user, featured] = await Promise.all([getCurrentUser(), getFeaturedCourses()]);
  return (
    <div className="page-wide">
      <section className={hero.hero} aria-labelledby="home-heading">
        <div className={hero.main}>
          <p className={hero.eyebrow}>Rwanda Assistive Technology Access</p>
          <h1 id="home-heading" className={hero.title}>
            Welcome to RATA Academy
          </h1>
          <p className={hero.lead}>
            Online courses built so every learner can take part, on your own terms.
          </p>
          <div className={hero.actions}>
            {user ? (
              <Link className={hero.primary} href="/dashboard">
                Go to your dashboard
                <Icon icon={ArrowRight} />
              </Link>
            ) : (
              <>
                <Link className={hero.primary} href="/register">
                  Create an account
                  <Icon icon={ArrowRight} />
                </Link>
                <Link className={hero.ghost} href="/login">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
        <HeroArt />
      </section>
      {featured.length > 0 ? (
        <section aria-labelledby="featured-heading" className={styles.featured}>
          <h2 id="featured-heading">Featured courses</h2>
          <p>
            <Link href="/catalog">See all courses</Link>
          </p>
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