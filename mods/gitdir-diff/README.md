# Bash edit diffs with a separate Git directory

If a session starts in a folder whose `.git` file points to an in-tree
Git directory, a fetch can show Git's own bookkeeping as source edits.
For example, a worktree named `wt` under a project with `gitdir: ./.bare`
can show a diff for `.bare/worktrees/wt/FETCH_HEAD`.

From a checkout of this repository, load this optional mod in your project.

```sh
mod="$PWD/mods/gitdir-diff"
cd /path/to/project
claude --plugin-dir "$mod"
```

Ask Claude to run `git -C wt fetch`. Git's own output may mention
`FETCH_HEAD`. The file should no longer appear as an edit.

## Scope

The mod passes the Bash call through once and filters the edit metadata
on its way back. It checks the session root's `.git` file and verifies an
in-tree target containing `HEAD`, `objects` and `refs`. This works with
relative and absolute paths on POSIX systems. A directory called `.bare`
in an ordinary checkout remains visible.

This changes the preview and the stored Bash result for new commands. It
does not change Git, the files on disk, the underlying change detector or
existing transcript entries. If a preview was truncated, the mod cannot
restore hunks that Claude Code omitted. Unidentified files still count
towards the number of additional changes.

Ordinary `.git` directories, pointers outside the session root, paths
containing `..`, symlinked targets and unverifiable layouts keep the
original result. The mod uses the current Bash result's internal
`bashEditDiff` field. It leaves unfamiliar shapes alone.

## Tests

From the repository root, run
`CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test mods/gitdir-diff`.
