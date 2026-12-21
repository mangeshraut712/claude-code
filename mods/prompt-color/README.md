# Prompt color

This optional terminal mod colors the draft as you type, paste or recall
history. It works from the editor's text, so a session name in the border
doesn't change which text gets styled. The prompt mark (`❯`) sits outside
the editable text and keeps its native style.

Add `promptText` to the overrides in a
[custom theme](https://code.claude.com/docs/en/terminal-config#create-a-custom-theme).
For example, save the following as `~/.claude/themes/spring.json` (under
`$CLAUDE_CONFIG_DIR/themes` if configured).

```json
{
  "name": "Spring",
  "base": "dark",
  "overrides": { "promptText": "#00ff7f" }
}
```

From the repository root, start a named session with this theme.

```sh
claude --plugin-dir ./mods/prompt-color --settings '{"theme":"custom:spring"}' --name Garden
```

Type a question. The draft should be spring green, including after recalling
it with Up. A leading slash command name keeps its own highlighting.
The mod adds display styles only. It never inserts color codes into messages.

`promptText` is a mod option. Use a six-digit `#RRGGBB` string. The mod reads
up to 64 KiB of the selected theme at startup and on successful `config.set`
theme changes. Restart after editing the file. Built-in themes, unreadable
files and missing or invalid colors leave the default styling in place.

Run the regression tests with `claude plugin test ./mods/prompt-color`.
