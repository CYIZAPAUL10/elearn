// DRAFT wording. Your organisation's legal adviser must approve it before the feature is used.
// When the text changes, change CONSENT_VERSION in backend/src/modules/at/at.service.ts as well.
export const CONSENT_POINTS: { heading: string; text: string }[] = [
  {
    heading: "Why we ask.",
    text: "Your organisation wants to know which assistive technology its learners use, so it can make its courses work well for everyone.",
  },
  {
    heading: "What we ask.",
    text: "Which tools you use, chosen from a short list. There is no box for free text.",
  },
  {
    heading: "Who can see it.",
    text: "Only you can see your own choices. Your organisation sees totals only, and only when at least 10 people have shared. It never sees names, or who chose what.",
  },
  {
    heading: "How it is kept.",
    text: "Your choices are stored separately from your learning records, and they are encrypted.",
  },
  {
    heading: "It is your choice.",
    text: "You can use every course whether you share or not. Sharing does not change your progress, results or certificates.",
  },
  {
    heading: "Changing your mind.",
    text: "You can change your choices, or withdraw, at any time on this page. Withdrawing deletes what you shared.",
  },
];