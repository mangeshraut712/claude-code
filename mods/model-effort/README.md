# Set model and effort together

This optional terminal mod implements the one-line switch requested in
[#114186](https://github.com/anthropics/claude-code/issues/114186).
From the repository root, start a session with

    claude --plugin-dir ./mods/model-effort

Type one of these in the prompt box and press Enter.

    /model opus high
    /model sonnet --effort medium
    /model default auto

Wait for the two command results before sending the next prompt. The mod
runs the built-in `/model` command, checks the active model, then queues
the built-in `/effort` command. The same per-model limits, permissions and
**saved defaults for future sessions** apply as when you type each command
separately. To check the current level, run `/effort status`.

## Behavior and limits

- A bare `/model` still opens the picker. A single argument still goes to
  Claude Code unchanged. SDK, bridge and plugin commands pass through.
- The combined form takes a single model name or alias with no spaces and
  one of `low`, `medium`, `high`, `xhigh`, `max` or `auto`. It reserves
  multi-word input for this syntax. Mistyped levels show usage so they
  cannot become part of a saved model name.
- If the active selection cannot be confirmed in the model configuration
  row, the mod leaves effort alone. If the effort command fails, the
  model may already have changed. The two operations run separately.
- Tested in the macOS terminal CLI on 2.1.337 and 2.1.352. A host that
  reports a different label for the default model may require the separate
  `/effort` command.

Run the tests with `claude plugin test mods/model-effort`.
