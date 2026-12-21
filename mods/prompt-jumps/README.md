# Prompt jumps

Jump between your prompts and assistant replies in fullscreen terminal chat
without opening the transcript viewer. All shortcuts start disabled.
Use Claude Code 2.1.337 or later for the tested setup. The [key hook was added in 2.1.333](https://github.com/anthropics/claude-code/blob/a24ca3c792688417179a09293b08acc3720a322f/CHANGELOG.md#L1818),
so earlier releases cannot run this mod.

## Move between assistant replies

To try [reply navigation](https://github.com/anthropics/claude-code/issues/109339)
from the repository root, run

    claude --plugin-dir mods/prompt-jumps --settings '{"tui":"fullscreen","pluginConfigs":{"prompt-jumps":{"options":{"responses":true}}}}'

With the cursor in the prompt box, press **F9** to go back one reply and
**F10** to go forward. If you're partway through a long reply, the first
**F9** shows its opening line. Press **F9** again to read the previous one.
After the last reply, **F10** returns to the bottom. Your draft stays in
the editor.

Each turn has one stop at the first assistant reply block the terminal
renders after a prompt. Later blocks in that turn and tool rows are
skipped. The terminal may leave a pinned prompt above the first line.
Set `responses` to `false` to turn off these two keys. The prompt shortcuts
below work independently.

## Return to the latest prompt

Keep auto-scroll on while Claude works. When you're ready to read the
answer, press **F6** to bring your latest prompt and the start of the
reply into view, even if you've scrolled back several turns. The jump
only happens on a keypress. Your unsent draft stays in the editor.

To try it from the repository root, run

    claude --plugin-dir mods/prompt-jumps --settings '{"tui":"fullscreen","pluginConfigs":{"prompt-jumps":{"options":{"lastPrompt":"f6"}}}}'

If the terminal intercepts **F6**, set `lastPrompt` to `alt-end` for
**Alt+End**. Set it to `off` to disable the jump.

## Move between prompts

You can also enable the previous and next keys on their own or alongside
`lastPrompt`. To enable all three prompt keys, run

    claude --plugin-dir mods/prompt-jumps --settings '{"tui":"fullscreen","pluginConfigs":{"prompt-jumps":{"options":{"lastPrompt":"f6","shortcuts":"function-keys"}}}}'

With a conversation longer than the screen, press **F7** to reveal the
preceding prompt and **F8** to move forward. At the last prompt, **F8**
returns to the bottom and resumes following new output. Set `shortcuts`
to `alt-page` for **Alt+PageUp** and **Alt+PageDown**.

## Behavior and limits

The mod uses the terminal's key and scroll hooks. Existing keybindings take
precedence. Only prompts typed by the user start new turns.
The mod tracks message IDs in the order the host renders them and uses
the top visible message to follow manual scrolling. It cannot jump to a
row the host has never rendered. The host controls the pinned header
above the transcript, which can still show an earlier prompt after a jump.

For automation, send separate key events. The terminal can combine keys
received together into a single read that bypasses the key hook. The
shortcuts are plugin options and do not add actions to `keybindings.json`.

Run the tests with `claude plugin test mods/prompt-jumps`.
