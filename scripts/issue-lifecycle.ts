// Single source of truth for issue lifecycle labels, timeouts, and messages.

export const lifecycle = [
  {
    label: "invalid",
    days: 3,
    reason: "this doesn't appear to be about Claude Code",
    nudge: "This doesn't appear to be about [Claude Code](https://github.com/anthropics/claude-code). For general Anthropic support, visit [support.anthropic.com](https://support.anthropic.com).",
  },
  {
    label: "needs-repro",
    days: 7,
    reason: "we still need reproduction steps to investigate",
    nudge: "We weren't able to reproduce this. Could you provide steps to trigger the issue — what you ran, what happened, and what you expected?",
  },
  {
    label: "needs-info",
    days: 7,
    reason: "we still need a bit more information to move forward",
    nudge: "We need more information to continue investigating. Can you make sure to include your Claude Code version (`claude --version`), OS, and any error messages or logs?",
  },
  {
    label: "stale",
    days: 14,
    reason: "inactive for too long",
    nudge: "This issue has been automatically marked as stale due to inactivity.",
  },
  {
    label: "autoclose",
    days: 14,
    reason: "inactive for too long",
    nudge: "This issue has been marked for automatic closure.",
  },
] as const;

export type LifecycleLabel = (typeof lifecycle)[number]["label"];

export function lifecycleComment(
  entry: (typeof lifecycle)[number],
  author?: string,
  labeledAt = new Date()
): string {
  if (entry.label !== "stale") {
    return `${entry.nudge} This issue will be closed automatically if there's no activity within ${entry.days} days.`;
  }

  const deadline = new Date(labeledAt);
  deadline.setUTCDate(deadline.getUTCDate() + entry.days);
  const date = deadline.toISOString().slice(0, 10);
  const mention = author ? `@${author}\n\n` : "";
  return `${mention}${entry.nudge} If this is still happening, please leave a comment with an update to keep the issue open. Otherwise, it may be closed automatically on or after ${date} (UTC).`;
}

export const STALE_UPVOTE_THRESHOLD = 10;

// Issues with any of these labels are never marked or closed as stale.
export const STALE_EXEMPT_LABELS = ["has repro", "reproduced", "data-loss", "high-priority"];
