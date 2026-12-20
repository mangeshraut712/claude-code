# Highlight slash commands in prompt history

This optional terminal mod addresses [#117140](https://github.com/anthropics/claude-code/issues/117140).
When Down recalls a prompt with the caret on the initial slash, the mod
colors the command using the theme's suggestion color. Arguments keep
their usual formatting. Up normally puts the caret at the end, where the
terminal already highlights the command.

From the repository root, run `claude --plugin-dir ./mods/history-highlight`
to try it for one session. Restart without that flag to remove it.

1. Send a short prompt, run `/help`, close Help and send another prompt.
2. Press Up twice to see `/help`, then Up again to see the first prompt.
3. Press Down. The command should have the same color as before, with
   the cursor on the slash. Down again should show the newer prompt.

The mod listens only for history recalls with the caret at offset zero.
It checks the leading token against the current command list and verifies
the draft and caret again before painting. It makes no edits, submits
nothing and stores no history. Names absent from the command list keep
their native appearance.

Run `claude plugin test mods/history-highlight` to exercise the hook.
