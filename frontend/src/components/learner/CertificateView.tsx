/* eslint-disable @next/next/no-img-element */
import { formatIssued } from "@/lib/certificates-format";
import type { CertificateDesign, DesignImages } from "@/lib/certificate-design";
import styles from "./CertificateView.module.css";
type Props = {
  design: CertificateDesign;
  images: DesignImages;
  recipientName: string;
  courseTitle: string;
  organizationName: string;
  issuedAt: string;
  headingId: string;
  // The studio preview sits inside a page that already has a main heading.
  headingLevel?: 1 | 2 | 3;
};
// The certificate as a page. It is also what the designer previews, so both always agree.
export default function CertificateView(p: Props) {
  const { design: d, images } = p;
  const Heading = p.headingLevel === 3 ? "h3" : p.headingLevel === 2 ? "h2" : "h1";
  const logos = d.logos
    .map((l, i) => ({ alt: l.alt, src: images.logos[i] ?? null }))
    .filter((x): x is { alt: string; src: string } => x.src !== null);
  return (
    <article aria-labelledby={p.headingId} className={styles.paper} data-accent={d.accent} data-layout={d.layout}>
      {images.background ? (
        <>
          <img className={styles.bg} src={images.background} alt="" aria-hidden="true" />
          
        </>
      ) : null}
      <div className={styles.content}>
        {logos.length > 0 ? (
          <ul className={styles.logos}>
            {logos.map((l, i) => (
              <li key={i}>
                <img className={styles.logo} src={l.src} alt={l.alt} />
              </li>
            ))}
          </ul>
        ) : null}
        <Heading id={p.headingId} className={styles.title}>
          {d.title}
        </Heading>
        <p className={styles.line}>{d.intro}</p>
        <p className={styles.name}>{p.recipientName}</p>
        <p className={styles.line}>{d.body}</p>
        <p className={styles.course}>{d.courseTitle?.trim() || p.courseTitle}</p>
        <p className={styles.line}>Offered by {p.organizationName}</p>
        <p className={styles.date}>
          Date issued: <time dateTime={p.issuedAt}>{formatIssued(p.issuedAt)}</time>.
        </p>
        {d.signers.length > 0 ? (
          <ul className={styles.signers}>
            {d.signers.map((s, i) => {
              const src = images.signatures[i] ?? null;
              const stamp = images.stamps?.[i] ?? null;
              return (
                <li key={i} className={styles.signer}>
                  {src || stamp ? (
                    <span className={styles.marks}>
                      {src ? <img className={styles.signature} src={src} alt={`Signature of ${s.name}`} /> : null}
                      {stamp ? <img className={styles.stamp} src={stamp} alt={`Stamp of ${s.name}`} /> : null}
                    </span>
                  ) : null}
                  <span className={styles.rule} aria-hidden="true" />
                  <span className={styles.signerName}>{s.name}</span>
                  {s.title ? <span className={styles.signerTitle}>{s.title}</span> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </article>
  );
}