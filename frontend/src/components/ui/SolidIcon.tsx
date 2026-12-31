import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";

// Icons by Font Awesome (https://fontawesome.com), used under the CC BY 4.0 licence.
/** A filled icon. Decorative: always put words next to it, even if only screen readers get them. */
export default function SolidIcon({ icon, size = 22 }: { icon: IconDefinition; size?: number }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={size} height={size} fill="currentColor" aria-hidden="true" focusable="false">
      <path d={Array.isArray(path) ? path.join(" ") : path} />
    </svg>
  );
}
