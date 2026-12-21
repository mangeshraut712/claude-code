# Run sequential prompts in one session

Run this example from the workspace you want Claude to use. It needs Python
3.9 or later and a configured `claude` on your PATH. On Windows, use
`py -3` in place of `python3`.

```sh
python3 examples/headless/chain.py "Summarize the changes" --then "Which edge case most needs a test?" --then "Draft that test" --output-format json
```

The Python script handles `--then`. It starts one `claude -p` process using
[streaming JSON input and output](https://code.claude.com/docs/en/cli-reference).
It waits for each result before writing the next prompt, so each step gets
a separate turn with the earlier conversation in context. Use `--max-turns N`
to limit the number of turns Claude can take on each prompt.

Only a result with `subtype` equal to `success` and `is_error` equal to
`false` advances the chain. A failed result, a turn limit or a broken
stream stops the run with a nonzero exit code. A successful CLI result
doesn't verify that a requested task succeeded. For example, Claude could
report a failing test in a successful response.

The script runs unattended with `--permission-prompts none`. Claude's
permission rules still apply. Tools that would require interactive approval
are denied. Earlier edits are not rolled back if a later step fails.

## Output

- `text` prints each successful reply as it arrives. Errors go to stderr.
- `json` prints an array of result events at the end of a run, including
  a failed result if Claude returned one.
- `stream-json` prints each result event on its own line as it arrives.
  It omits intermediate events such as tool calls.

Both JSON formats add a 1-based `step` field and keep Claude's original
result fields, including `session_id`. Check the exit status even when a
result was printed.

## Offline tests

Run `python3 -m unittest discover -s examples/headless -v` from the repository
root. The tests use a local stand-in for the CLI and make no API calls.
