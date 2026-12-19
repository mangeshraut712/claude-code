# Prompt jumps

In fullscreen terminal chat, jump between your prompts without opening the
transcript viewer. This optional mod leaves the shortcuts off until you
choose a pair. Use Claude Code 2.1.337 or later for the tested setup.
The [key hook was added in 2.1.333](https://github.com/anthropics/claude-code/blob/a24ca3c792688417179a09293b08acc3720a322f/CHANGELOG.md#L1818), so
2.1.328 cannot run this mod.

To try it from the repository root, run

    claude --plugin-dir mods/prompt-jumps --settings '{"tui":"fullscreen","pluginConfigs":{"prompt-jumps":{"options":{"shortcuts":"function-keys"}}}}'

With a conversation longer than the screen, press **F7** to reveal the
preceding prompt and **F8** to move forward. At the last prompt, **F8**
returns to the bottom and resumes following new output. Your draft stays
in the editor. If the terminal intercepts function keys, use `alt-page`
instead for **Alt+PageUp** and **Alt+PageDown**.

The mod uses the terminal's key and scroll hooks. Existing keybindings take
precedence. Only prompts marked as typed by the user are destinations.
The mod tracks message IDs in the order the host renders them and uses
the top visible message to follow manual scrolling. It cannot jump to a
prompt the host has never rendered. The host controls the pinned header
above the transcript, which can still show an earlier prompt after a jump.

For automation, send separate key events. The terminal can combine keys
received together into a single read that bypasses the key hook. The
shortcuts are plugin options and do not add actions to `keybindings.json`.

Run the tests with `claude plugin test mods/prompt-jumps`.
