@'
# Security notes

Dated 2026-12-13. Review again at every dependency audit and before launch.

## Accepted dependency findings (npm audit --omit=dev)

| Package | Where it comes from | Why it is accepted | Revisit when |
|---|---|---|---|
| deepmerge-ts, effect (backend, high) | Prisma command-line tool (@prisma/config) | Used only when the Prisma CLI reads its config at migrate time. No visitor input reaches it. The API does not run this code per request. The fix is Prisma 7, a breaking upgrade. | We plan the Prisma 7 upgrade |
| postcss (frontend, high) | Bundled inside Next.js 15.5.29 | Only processes our own stylesheets at build time. No visitor can supply CSS. The fix is the Next.js 16 upgrade. | We plan the Next.js 16 upgrade |

## Fixed

- 2026-12-13: Next.js 15.5.28 to 15.5.29 (November 2026 security release: Edge cookie header, response framing, SVG image optimizer).

## Held back on purpose (major versions, need their own tested step)

Prisma 7, pg-boss 12, Next.js 16, Tiptap 3, ESLint 10, TypeScript 7.

## Policies awaiting the NGO's legal adviser

- Assistive-technology opt-in consent text is a DRAFT. The switch (AT_OPT_IN_ENABLED) stays OFF until it is approved.
- Certificates keep the person's name after the person deletes their account.
'@ | Set-Content -Encoding utf8 docs\security-notes.md