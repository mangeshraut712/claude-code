import { expect, test } from "bun:test";
import { lifecycle, lifecycleComment } from "./issue-lifecycle.ts";

const stale = lifecycle.find((entry) => entry.label === "stale")!;

test("the stale notice names the author, UTC deadline and how to respond", () => {
  const body = lifecycleComment(stale, "octocat", new Date("2026-12-24T23:00:00Z"));
  expect(body).toContain("@octocat");
  expect(body).toContain("2027-01-07");
  expect(body).toContain("UTC");
  expect(body).toContain("comment");
});

test("a missing author still gets a dated warning without a mention", () => {
  const body = lifecycleComment(stale, undefined, new Date("2028-02-15T10:00:00Z"));
  expect(body).not.toContain("@");
  expect(body).toContain("2028-02-29");
});

test("other lifecycle labels keep their original messages", () => {
  for (const entry of lifecycle) {
    if (entry.label === "stale") continue;
    expect(lifecycleComment(entry, "octocat")).toBe(
      `${entry.nudge} This issue will be closed automatically if there's no activity within ${entry.days} days.`
    );
  }
});
