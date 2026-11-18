import { describe, expect, it } from "vitest";
import {
  CONFLICT_TEXT,
  SAVE_DELAY_MS,
  draftKey,
  initAutosave,
  reduce,
  resolveDraft,
  retryDelay,
  statusText,
  type AutosaveEffect,
  type AutosaveEvent,
  type AutosaveState,
} from "./autosave";

function play(state: AutosaveState, ...events: AutosaveEvent[]) {
  let s = state;
  const effects: AutosaveEffect[] = [];
  for (const e of events) {
    const step = reduce(s, e);
    s = step.state;
    effects.push(...step.effects);
  }
  return { state: s, effects };
}

const fresh = () => initAutosave(1);
const P = "Merged table cells are not supported. Split them back into single cells.";
const saving = () => play(fresh(), { type: "edited", now: 1000 }, { type: "tick", now: 31_000 });

describe("saving after edits", () => {
  it("starts clean and saved", () => {
    const s = fresh();
    expect(s.status).toBe("saved");
    expect(s.dirty).toBe(false);
    expect(s.version).toBe(1);
  });

  it("waits 30 seconds after the first edit, says nothing, and does not move the time on later edits", () => {
    const first = play(fresh(), { type: "edited", now: 1000 });
    expect(first.state.status).toBe("unsaved");
    expect(first.state.dueAt).toBe(1000 + SAVE_DELAY_MS);
    expect(first.effects).toEqual([{ type: "wake", at: 31_000 }]);
    expect(first.state.announcement).toBeNull();

    const second = play(first.state, { type: "edited", now: 5000 });
    expect(second.state.dueAt).toBe(31_000);
    expect(second.effects).toEqual([]);
    expect(second.state.revision).toBe(2);
  });

  it("never postpones the save past 30 seconds, however long the author keeps typing", () => {
    const events: AutosaveEvent[] = [0, 5000, 10_000, 15_000, 20_000, 25_000].map((now) => ({ type: "edited", now }));
    const typed = play(fresh(), ...events);
    expect(typed.state.dueAt).toBe(30_000);
  });

  it("saves when the time is up, and not before", () => {
    const edited = play(fresh(), { type: "edited", now: 1000 }, { type: "edited", now: 5000 }).state;
    expect(play(edited, { type: "tick", now: 30_999 }).effects).toEqual([]);
    const due = play(edited, { type: "tick", now: 31_000 });
    expect(due.effects).toEqual([{ type: "save", revision: 2 }]);
    expect(due.state.status).toBe("saving");
    expect(due.state.inFlight).toBe(true);
  });

  it("saves at once when focus leaves the editor, and only if there is something to save", () => {
    const edited = play(fresh(), { type: "edited", now: 1000 }).state;
    expect(play(edited, { type: "blurred", now: 2000 }).effects).toEqual([{ type: "save", revision: 1 }]);
    expect(play(fresh(), { type: "blurred", now: 2000 }).effects).toEqual([]);
  });

  it("saves on request, and does nothing when there is nothing to save", () => {
    const edited = play(fresh(), { type: "edited", now: 1000 }).state;
    expect(play(edited, { type: "saveNow", now: 2000 }).effects).toEqual([{ type: "save", revision: 1 }]);
    expect(play(fresh(), { type: "saveNow", now: 2000 }).effects).toEqual([]);
  });

  it("never starts a second save while one is running", () => {
    const running = saving().state;
    expect(play(running, { type: "blurred", now: 32_000 }).effects).toEqual([]);
    expect(play(running, { type: "saveNow", now: 32_000 }).effects).toEqual([]);
    expect(play(running, { type: "tick", now: 99_000 }).effects).toEqual([]);
  });

  it("marks the lesson saved and says so once", () => {
    const done = play(saving().state, { type: "saved", now: 33_000, version: 2, revision: 1 }).state;
    expect(done.status).toBe("saved");
    expect(done.dirty).toBe(false);
    expect(done.version).toBe(2);
    expect(done.announcement).toEqual({ id: 1, text: "Saved" });
    expect(statusText(done)).toBe("Saved");
  });

  it("does not lose edits made while a save is running", () => {
    const edited = play(saving().state, { type: "edited", now: 32_000 });
    expect(edited.state.status).toBe("saving");
    expect(edited.effects).toEqual([]);

    const done = play(edited.state, { type: "saved", now: 33_000, version: 2, revision: 1 });
    expect(done.state.status).toBe("unsaved");
    expect(done.state.dirty).toBe(true);
    expect(done.state.version).toBe(2);
    expect(done.effects).toEqual([{ type: "wake", at: 63_000 }]);
    expect(play(done.state, { type: "tick", now: 63_000 }).effects).toEqual([{ type: "save", revision: 2 }]);
  });
});

describe("failures and retrying", () => {
  it("doubles the wait between retries, up to a minute", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 100].map(retryDelay)).toEqual([
      2000, 2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000, 60_000,
    ]);
  });

  it("retries after a network failure, announcing it once, and says Saved when it works", () => {
    const failed = play(saving().state, { type: "failed", now: 32_000, kind: "network" });
    expect(failed.state.status).toBe("retrying");
    expect(failed.state.failures).toBe(1);
    expect(failed.effects).toEqual([{ type: "wake", at: 34_000 }]);
    expect(failed.state.announcement).toEqual({ id: 1, text: "Not saved, retrying" });
    expect(statusText(failed.state)).toBe("Not saved, retrying");

    const retry = play(failed.state, { type: "tick", now: 34_000 });
    expect(retry.effects).toEqual([{ type: "save", revision: 1 }]);
    expect(retry.state.status).toBe("retrying");

    const again = play(retry.state, { type: "failed", now: 35_000, kind: "server" });
    expect(again.state.failures).toBe(2);
    expect(again.effects).toEqual([{ type: "wake", at: 39_000 }]);
    expect(again.state.announcement?.id).toBe(1); // not announced again

    const worked = play(again.state, { type: "tick", now: 39_000 }, { type: "saved", now: 40_000, version: 2, revision: 1 });
    expect(worked.state.status).toBe("saved");
    expect(worked.state.failures).toBe(0);
    expect(worked.state.announcement).toEqual({ id: 2, text: "Saved" });
  });

  it("keeps the retry timer when the author keeps typing", () => {
    const failed = play(saving().state, { type: "failed", now: 32_000, kind: "network" }).state;
    const typed = play(failed, { type: "edited", now: 33_000 });
    expect(typed.state.status).toBe("retrying");
    expect(typed.state.dueAt).toBe(34_000);
    expect(typed.effects).toEqual([]);
  });

  it("stops everything on a conflict, and waits for the author to choose", () => {
    const conflict = play(saving().state, { type: "failed", now: 32_000, kind: "conflict" });
    expect(conflict.state.status).toBe("conflict");
    expect(conflict.state.announcement).toEqual({ id: 1, text: CONFLICT_TEXT });
    expect(conflict.effects).toEqual([]);

    const after = play(
      conflict.state,
      { type: "blurred", now: 33_000 },
      { type: "saveNow", now: 33_000 },
      { type: "edited", now: 34_000 },
      { type: "tick", now: 999_000 },
    );
    expect(after.effects).toEqual([]);
    expect(after.state.status).toBe("conflict");
    expect(after.state.dirty).toBe(true);
  });

  it("lets the author take the newer version, or keep theirs", () => {
    const conflict = play(saving().state, { type: "failed", now: 32_000, kind: "conflict" }).state;

    const adopted = play(conflict, { type: "adoptServer", version: 7 });
    expect(adopted.state.status).toBe("saved");
    expect(adopted.state.version).toBe(7);
    expect(adopted.state.dirty).toBe(false);
    expect(adopted.state.announcement?.text).toBe("Showing the newer version of this lesson.");

    const kept = play(conflict, { type: "keepMine", now: 40_000, version: 7 });
    expect(kept.state.status).toBe("saving");
    expect(kept.state.version).toBe(7);
    expect(kept.effects).toEqual([{ type: "save", revision: 1 }]);
  });

  it("explains a signed-out author, keeps the work, and lets them save again", () => {
    const out = play(saving().state, { type: "failed", now: 32_000, kind: "signed_out" });
    expect(out.state.status).toBe("blocked");
    expect(statusText(out.state)).toContain("You are signed out");
    expect(out.state.announcement?.text).toContain("signed out");

    const typed = play(out.state, { type: "edited", now: 33_000 }, { type: "blurred", now: 34_000 });
    expect(typed.effects).toEqual([]);
    const again = play(typed.state, { type: "saveNow", now: 35_000 });
    expect(again.effects).toEqual([{ type: "save", revision: 2 }]);
    expect(again.state.status).toBe("saving");
  });

  it("explains content the server refused and a lost permission", () => {
    const invalid = play(saving().state, { type: "failed", now: 32_000, kind: "invalid" }).state;
    expect(statusText(invalid)).toBe("Not saved: The lesson contains content that is not allowed.");
    const forbidden = play(saving().state, { type: "failed", now: 32_000, kind: "forbidden" }).state;
    expect(statusText(forbidden)).toContain("no longer have permission");
  });
});

describe("a problem in the text", () => {
  it("blocks saving, says why once, and starts saving again when it is fixed", () => {
    const first = play(fresh(), { type: "edited", now: 1000, problems: [P] });
    expect(first.state.status).toBe("blocked");
    expect(first.state.blockedBy).toBe("content");
    expect(statusText(first.state)).toBe(`Not saved: ${P}`);
    expect(first.state.announcement).toEqual({ id: 1, text: `Not saved. ${P}` });
    expect(first.effects).toEqual([]);

    const same = play(first.state, { type: "edited", now: 2000, problems: [P] });
    expect(same.state.announcement?.id).toBe(1);
    const other = play(same.state, { type: "edited", now: 3000, problems: ["Another problem."] });
    expect(other.state.announcement?.id).toBe(2);

    const nothing = play(
      other.state,
      { type: "tick", now: 999_000 },
      { type: "blurred", now: 999_000 },
      { type: "saveNow", now: 999_000 },
    );
    expect(nothing.effects).toEqual([]);

    const fixed = play(other.state, { type: "edited", now: 5000 });
    expect(fixed.state.status).toBe("unsaved");
    expect(fixed.state.blockedBy).toBeNull();
    expect(fixed.effects).toEqual([{ type: "wake", at: 35_000 }]);
    expect(statusText(fixed.state)).toBe("Unsaved changes");
  });

  it("is cleared when the author fixes it while a save is still running", () => {
    const s = play(saving().state, { type: "edited", now: 32_000, problems: ["P"] }, { type: "edited", now: 33_000 });
    expect(s.state.status).toBe("saving");
    expect(s.state.blockedBy).toBeNull();
    expect(statusText(s.state)).toBe("Saving…");

    const done = play(s.state, { type: "saved", now: 34_000, version: 2, revision: 1 });
    expect(done.state.status).toBe("unsaved");
    expect(done.state.detail).toBe("");
    expect(done.effects).toEqual([{ type: "wake", at: 64_000 }]);
  });

  it("stays blocked when a running save finishes and the problem is still there", () => {
    const s = play(saving().state, { type: "edited", now: 32_000, problems: ["P"] });
    const done = play(s.state, { type: "saved", now: 33_000, version: 2, revision: 1 });
    expect(done.state.status).toBe("blocked");
    expect(done.state.detail).toBe("P");
    expect(done.state.version).toBe(2);
    expect(done.state.dirty).toBe(true);
    expect(done.effects).toEqual([]);
  });

  it("does not start pointless retries when the network fails while the text has a problem", () => {
    const s = play(saving().state, { type: "edited", now: 32_000, problems: ["P"] });
    const failed = play(s.state, { type: "failed", now: 33_000, kind: "network" });
    expect(failed.state.status).toBe("blocked");
    expect(failed.effects).toEqual([]);

    const fixed = play(failed.state, { type: "edited", now: 34_000 });
    expect(fixed.state.status).toBe("unsaved");
    expect(fixed.effects).toEqual([{ type: "wake", at: 64_000 }]);
  });

  it("is not forgotten when the author keeps their version after a conflict", () => {
    const s = play(saving().state, { type: "edited", now: 32_000, problems: ["P"] }, { type: "failed", now: 33_000, kind: "conflict" });
    expect(s.state.status).toBe("conflict");
    const kept = play(s.state, { type: "keepMine", now: 34_000, version: 5 });
    expect(kept.state.status).toBe("blocked");
    expect(kept.state.version).toBe(5);
    expect(kept.effects).toEqual([]);
  });
});

describe("what the status line says", () => {
  it("has plain words for every status", () => {
    const base = fresh();
    expect(statusText({ ...base, status: "saved" })).toBe("Saved");
    expect(statusText({ ...base, status: "unsaved" })).toBe("Unsaved changes");
    expect(statusText({ ...base, status: "saving" })).toBe("Saving…");
    expect(statusText({ ...base, status: "retrying" })).toBe("Not saved, retrying");
    expect(statusText({ ...base, status: "conflict" })).toContain("newer version");
    expect(statusText({ ...base, status: "blocked", detail: "Something is wrong." })).toBe("Not saved: Something is wrong.");
  });
});

describe("the copy kept on this device", () => {
  it("is keyed by course and lesson", () => {
    expect(draftKey("c1", "l1")).toBe("lesson-draft:c1:l1");
  });

  it("is ignored when there is none, or when the server already has that text", () => {
    expect(resolveDraft({ version: 3, key: "a" }, null)).toBe("use_server");
    expect(resolveDraft({ version: 3, key: "a" }, { baseVersion: 2, key: "a", savedAt: 1 })).toBe("use_server");
  });

  it("is offered back when it was made on the current version", () => {
    expect(resolveDraft({ version: 3, key: "a" }, { baseVersion: 3, key: "b", savedAt: 1 })).toBe("offer_restore");
  });

  it("is put up for review when the lesson changed on the server afterwards", () => {
    expect(resolveDraft({ version: 4, key: "a" }, { baseVersion: 3, key: "b", savedAt: 1 })).toBe("offer_review");
  });
});

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("random use never leaves a stuck or inconsistent state", () => {
  function checkInvariants(s: AutosaveState, label: string) {
    if (s.status === "saved") {
      expect(s.dirty, label).toBe(false);
      expect(s.inFlight, label).toBe(false);
      expect(s.dueAt, label).toBeNull();
      expect(s.blockedBy, label).toBeNull();
    }
    if (s.status === "unsaved") {
      expect(s.dirty, label).toBe(true);
      expect(s.dueAt, label).not.toBeNull();
    }
    if (s.status === "saving") expect(s.inFlight, label).toBe(true);
    if (["retrying", "blocked", "conflict"].includes(s.status)) expect(s.dirty, label).toBe(true);
    if (s.status === "blocked") expect(s.blockedBy, label).not.toBeNull();
    if (s.blockedBy !== null) expect(["blocked", "conflict"], label).toContain(s.status);
  }

  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`seed ${seed}: invariants hold at every step, and every run ends saved`, () => {
      const rand = mulberry32(seed);
      let s = fresh();
      let pending = 0;
      let now = 0;

      const step = (e: AutosaveEvent) => {
        const prev = s;
        const r = reduce(s, e);
        s = r.state;
        for (const f of r.effects) {
          if (f.type === "save") {
            expect(prev.inFlight, `second save started during ${JSON.stringify(e)}`).toBe(false);
            pending = f.revision;
          }
        }
        checkInvariants(s, JSON.stringify(e));
      };

      for (let i = 0; i < 1500; i++) {
        now += Math.floor(rand() * 40_000);
        const roll = Math.floor(rand() * 14);
        if (s.inFlight && roll >= 9) {
          const r = rand();
          if (r < 0.6) step({ type: "saved", now, version: s.version + 1, revision: pending });
          else if (r < 0.75) step({ type: "failed", now, kind: "network" });
          else if (r < 0.85) step({ type: "failed", now, kind: "server" });
          else if (r < 0.92) step({ type: "failed", now, kind: "conflict" });
          else step({ type: "failed", now, kind: (["invalid", "signed_out", "forbidden"] as const)[Math.floor(rand() * 3)] });
        } else if (s.status === "conflict" && roll >= 12) {
          if (rand() < 0.5) step({ type: "adoptServer", version: s.version + 1 });
          else step({ type: "keepMine", now, version: s.version + 1 });
        } else if (roll <= 3) step({ type: "edited", now });
        else if (roll === 4) step({ type: "edited", now, problems: [P] });
        else if (roll === 5) step({ type: "blurred", now });
        else if (roll <= 7) step({ type: "tick", now });
        else if (roll === 8) step({ type: "saveNow", now });
      }

      // Now behave sensibly and check that nothing is stuck.
      for (let i = 0; i < 200 && s.status !== "saved"; i++) {
        now += 100_000;
        if (s.inFlight) step({ type: "saved", now, version: s.version + 1, revision: pending });
        else if (s.status === "conflict") step({ type: "keepMine", now, version: s.version + 1 });
        else if (s.blockedBy === "server") step({ type: "saveNow", now });
        else if (s.blockedBy === "content") step({ type: "edited", now });
        else step({ type: "tick", now });
      }
      expect(s.status).toBe("saved");
    });
  }
});