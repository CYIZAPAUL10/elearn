// The save logic of the lesson editor, as a pure function. The editor page feeds it
// events (an edit, a blur, a timer, the server's answer) and carries out the
// effects it returns (save now, wake me at this time). No timers or network here,
// so every case can be tested.

// Work is saved at most 30 seconds after the first unsaved change, even if the
// author never stops typing (PRD F2: every 30 seconds, and on blur).
export const SAVE_DELAY_MS = 30_000;
export const RETRY_DELAYS_MS = [2_000, 4_000, 8_000, 16_000, 32_000, 60_000] as const;

export type SaveStatus = "saved" | "unsaved" | "saving" | "retrying" | "conflict" | "blocked";
export type FailureKind = "network" | "server" | "conflict" | "invalid" | "signed_out" | "forbidden";
export type Announcement = { id: number; text: string };

export type AutosaveState = {
  status: SaveStatus;
  version: number; // the last version the server confirmed
  revision: number; // counts edits, so edits made during a save are never lost
  dirty: boolean;
  inFlight: boolean;
  failures: number;
  dueAt: number | null;
  blockedBy: "content" | "server" | null;
  detail: string;
  announcement: Announcement | null; // spoken once by a polite live region when its id changes
};

export type AutosaveEvent =
  | { type: "edited"; now: number; problems?: string[] }
  | { type: "blurred"; now: number }
  | { type: "tick"; now: number }
  | { type: "saveNow"; now: number }
  | { type: "saved"; now: number; version: number; revision: number }
  | { type: "failed"; now: number; kind: FailureKind }
  | { type: "adoptServer"; version: number }
  | { type: "keepMine"; now: number; version: number };

export type AutosaveEffect = { type: "save"; revision: number } | { type: "wake"; at: number };
export type Step = { state: AutosaveState; effects: AutosaveEffect[] };

export const CONFLICT_TEXT =
  "Not saved. Someone else saved a newer version of this lesson. Choose how to continue.";

export function initAutosave(version: number): AutosaveState {
  return {
    status: "saved",
    version,
    revision: 0,
    dirty: false,
    inFlight: false,
    failures: 0,
    dueAt: null,
    blockedBy: null,
    detail: "",
    announcement: null,
  };
}

export function retryDelay(failures: number): number {
  const i = Math.min(Math.max(failures, 1), RETRY_DELAYS_MS.length) - 1;
  return RETRY_DELAYS_MS[i];
}

export function statusText(state: AutosaveState): string {
  switch (state.status) {
    case "saved":
      return "Saved";
    case "unsaved":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "retrying":
      return "Not saved, retrying";
    case "conflict":
      return "Not saved: someone else saved a newer version of this lesson";
    case "blocked":
      return `Not saved: ${state.detail}`;
  }
}

const say = (state: AutosaveState, text: string): Announcement => ({
  id: (state.announcement?.id ?? 0) + 1,
  text,
});

const noop = (state: AutosaveState): Step => ({ state, effects: [] });

const canSaveNow = (s: AutosaveState) =>
  s.dirty && !s.inFlight && s.status !== "conflict" && s.blockedBy === null;

function startSave(state: AutosaveState): Step {
  return {
    state: {
      ...state,
      inFlight: true,
      dueAt: null,
      blockedBy: null,
      detail: "",
      status: state.status === "retrying" ? "retrying" : "saving",
    },
    effects: [{ type: "save", revision: state.revision }],
  };
}

function block(state: AutosaveState, detail: string): Step {
  return {
    state: {
      ...state,
      status: "blocked",
      blockedBy: "server",
      detail,
      dueAt: null,
      announcement: say(state, `Not saved. ${detail}`),
    },
    effects: [],
  };
}

function onEdited(state: AutosaveState, e: Extract<AutosaveEvent, { type: "edited" }>): Step {
  const base: AutosaveState = { ...state, revision: state.revision + 1, dirty: true };

  if (e.problems && e.problems.length > 0) {
    const detail = e.problems[0];
    const changed = state.blockedBy !== "content" || state.detail !== detail;
    const next: AutosaveState = { ...base, status: "blocked", blockedBy: "content", detail, dueAt: null };
    return {
      state: changed ? { ...next, announcement: say(state, `Not saved. ${detail}`) } : next,
      effects: [],
    };
  }

  // Valid content. If it fixes an earlier problem in the text, that problem no longer applies.
  const cleared: AutosaveState =
    state.blockedBy === "content"
      ? { ...base, blockedBy: null, detail: "", status: state.inFlight ? "saving" : base.status }
      : base;

  // These situations keep their own timing.
  if (state.status === "conflict" || cleared.blockedBy === "server") return noop(cleared);
  if (state.inFlight || state.status === "retrying") return noop(cleared);
  if (cleared.status === "unsaved" && cleared.dueAt !== null) return noop(cleared);

  const dueAt = e.now + SAVE_DELAY_MS;
  return {
    state: { ...cleared, status: "unsaved", blockedBy: null, detail: "", dueAt },
    effects: [{ type: "wake", at: dueAt }],
  };
}

function onSaved(state: AutosaveState, e: Extract<AutosaveEvent, { type: "saved" }>): Step {
  const recovered = state.status === "retrying";
  const base: AutosaveState = { ...state, version: e.version, inFlight: false, failures: 0 };

  // A problem in the text is still there: the saved copy is old, and nothing more can be saved yet.
  if (state.blockedBy === "content") {
    return { state: { ...base, dirty: true, status: "blocked", dueAt: null }, effects: [] };
  }

  const cleanBase: AutosaveState = { ...base, blockedBy: null, detail: "" };

  if (state.revision > e.revision) {
    // Edits were made while this save was running.
    const dueAt = e.now + SAVE_DELAY_MS;
    return {
      state: {
        ...cleanBase,
        dirty: true,
        status: "unsaved",
        dueAt,
        announcement: recovered ? say(state, "Saved") : state.announcement,
      },
      effects: [{ type: "wake", at: dueAt }],
    };
  }

  return {
    state: { ...cleanBase, dirty: false, status: "saved", dueAt: null, announcement: say(state, "Saved") },
    effects: [],
  };
}

function onFailed(state: AutosaveState, e: Extract<AutosaveEvent, { type: "failed" }>): Step {
  const base: AutosaveState = { ...state, inFlight: false, dirty: true };
  switch (e.kind) {
    case "network":
    case "server": {
      const failures = state.failures + 1;
      // A problem in the text blocks saving anyway. Retrying would only fail again,
      // so no timer is started. Fixing the problem starts normal saving.
      if (state.blockedBy === "content") {
        return { state: { ...base, status: "blocked", failures, dueAt: null }, effects: [] };
      }
      const dueAt = e.now + retryDelay(failures);
      return {
        state: {
          ...base,
          status: "retrying",
          failures,
          dueAt,
          // Said once per outage, not on every retry.
          announcement: state.failures === 0 ? say(state, "Not saved, retrying") : state.announcement,
        },
        effects: [{ type: "wake", at: dueAt }],
      };
    }
    case "conflict":
      return {
        state: { ...base, status: "conflict", dueAt: null, announcement: say(state, CONFLICT_TEXT) },
        effects: [],
      };
    case "invalid":
      return block(base, "The lesson contains content that is not allowed.");
    case "signed_out":
      return block(base, "You are signed out. Your work is kept on this device.");
    case "forbidden":
      return block(base, "You no longer have permission to edit this lesson.");
  }
}

export function reduce(state: AutosaveState, event: AutosaveEvent): Step {
  switch (event.type) {
    case "edited":
      return onEdited(state, event);

    case "blurred":
      return canSaveNow(state) ? startSave(state) : noop(state);

    case "tick":
      if (state.dueAt === null || event.now < state.dueAt) return noop(state);
      return canSaveNow(state) ? startSave(state) : noop(state);

    case "saveNow":
      // Also works after "signed out": the author signs in again and presses save.
      if (!state.dirty || state.inFlight) return noop(state);
      if (state.status === "conflict" || state.blockedBy === "content") return noop(state);
      return startSave(state);

    case "saved":
      return onSaved(state, event);

    case "failed":
      return onFailed(state, event);

    case "adoptServer":
      return {
        state: {
          ...state,
          status: "saved",
          version: event.version,
          dirty: false,
          inFlight: false,
          failures: 0,
          dueAt: null,
          blockedBy: null,
          detail: "",
          announcement: say(state, "Showing the newer version of this lesson."),
        },
        effects: [],
      };

    case "keepMine": {
      const next: AutosaveState = { ...state, version: event.version, dirty: true, failures: 0 };
      // A problem in the text still blocks saving, whatever the author chose.
      if (state.blockedBy === "content") {
        return { state: { ...next, status: "blocked", dueAt: null }, effects: [] };
      }
      return startSave({ ...next, status: "unsaved", blockedBy: null, detail: "" });
    }
  }
}

// ---- A copy kept on this device, for network drops and expired sessions ----

export type DraftInfo = { baseVersion: number; key: string; savedAt: number };
export type ServerInfo = { version: number; key: string };
export type DraftChoice = "use_server" | "offer_restore" | "offer_review";

export const draftKey = (courseId: string, lessonId: string) => `lesson-draft:${courseId}:${lessonId}`;

// On opening a lesson: is there unsaved work on this device that the server does not have?
export function resolveDraft(server: ServerInfo, draft: DraftInfo | null): DraftChoice {
  if (!draft) return "use_server";
  if (draft.key === server.key) return "use_server"; // the server already has this text
  if (draft.baseVersion === server.version) return "offer_restore"; // my work, on the current version
  return "offer_review"; // the lesson changed on the server after the draft was made
}