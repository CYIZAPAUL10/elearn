import {
  faFacebookF,
  faInstagram,
  faLinkedinIn,
  faTiktok,
  faXTwitter,
  faYoutube,
  type IconDefinition,
} from "@fortawesome/free-brands-svg-icons";

// Icons by Font Awesome (https://fontawesome.com), used under the CC BY 4.0 licence.
const ICONS: Record<string, IconDefinition> = {
  Facebook: faFacebookF,
  X: faXTwitter,
  Instagram: faInstagram,
  LinkedIn: faLinkedinIn,
  YouTube: faYoutube,
  TikTok: faTiktok,
};

/** Decorative: the link around it always carries the name in words for screen readers. */
export default function SocialIcon({ name }: { name: string }) {
  const found = ICONS[name];
  if (!found) return <span aria-hidden="true">{name}</span>;
  const [width, height, , , path] = found.icon;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={Array.isArray(path) ? path.join(" ") : path} />
    </svg>
  );
}
