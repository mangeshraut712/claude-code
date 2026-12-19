# Raw Markdown in the terminal

This optional mod keeps the Markdown markers in your prompts and Claude's
replies. You can read `##` for a heading, `>` for a quote and the backticks
around inline code without relying on colour. Links keep their destinations
and tables keep their pipes and separator rows.

From the repository root, start Claude Code with the mod loaded.

```sh
claude --plugin-dir mods/raw-markdown
```

Raw Markdown starts on when the mod is loaded. In `/config`, toggle **Show raw
Markdown** to switch views. You can also type either command directly.

```text
/config raw-markdown.rawMarkdown=false
/config raw-markdown.rawMarkdown=true
```

Claude Code saves the preference. Load the mod again in later sessions to
use it. Screen reader mode works independently of this switch.

## Scope

The mod draws the source text supplied by the terminal. It labels speakers
on separate lines and normalizes CRLF line endings for display. Terminal
wrapping still applies. The mod does not edit the prompt, reply or model
request. When raw view is on, rich Markdown features such as clickable
links and syntax highlighting give way to plain text.

Other agents' messages, task notifications, summaries, custom drawings and
rows with unsupported control characters keep their normal presentation.
The mod leaves other surfaces alone.

## Verify

Run `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test mods/raw-markdown`.
For a manual check, ask for a reply containing a heading, a quote, an inline
command and a table. Toggle the setting and check the next prompt and reply.
Repeat with `--ax-screen-reader`.
