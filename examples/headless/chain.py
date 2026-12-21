#!/usr/bin/env python3
"""Run sequential prompts in one Claude Code print session."""

import argparse
import json
import subprocess
import sys


def read_result(stream):
    for line in stream:
        event = json.loads(line)
        if not isinstance(event, dict) or not isinstance(event.get("type"), str):
            raise ValueError("invalid Claude event")
        if event["type"] == "control_request":
            raise ValueError("unexpected request for interactive input")
        if event["type"] == "result":
            return event
    raise ValueError("Claude exited before returning a result")


def run(command, prompts, output_format):
    results = []
    success = False
    with subprocess.Popen(
        command, stdin=subprocess.PIPE, stdout=subprocess.PIPE
    ) as cli:
        try:
            for step, prompt in enumerate(prompts, 1):
                # Queued inputs can be combined into one turn. Send only one at a time.
                message = {
                    "type": "user",
                    "message": {"role": "user", "content": prompt},
                }
                cli.stdin.write((json.dumps(message) + "\n").encode("utf-8"))
                cli.stdin.flush()
                try:
                    result = read_result(cli.stdout)
                except ValueError as error:
                    raise ValueError(f"Step {step}: {error}") from error
                result["step"] = step
                success = (
                    result.get("subtype") == "success"
                    and result.get("is_error") is False
                )

                if output_format == "json":
                    results.append(result)
                elif output_format == "stream-json":
                    print(json.dumps(result), flush=True)
                elif success:
                    print(result.get("result", ""), flush=True)

                if not success:
                    reason = (
                        result.get("result")
                        or result.get("subtype")
                        or "invalid result"
                    )
                    print(f"Step {step} failed: {reason}", file=sys.stderr)
                    break

            # EOF ends print mode. Drain any trailing events before waiting.
            cli.stdin.close()
            for _ in cli.stdout:
                pass
            status = cli.wait()
        except BaseException:
            cli.kill()
            raise

    if output_format == "json":
        print(json.dumps(results))
    return status or (0 if success else 1)


def main(argv=None, *, cli=("claude",)):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("prompt")
    parser.add_argument("--then", action="append", default=[], metavar="PROMPT")
    parser.add_argument("--max-turns", type=int, help="Turn limit for each prompt")
    parser.add_argument(
        "--output-format", choices=["text", "json", "stream-json"], default="text"
    )
    args = parser.parse_args(argv)
    prompts = [args.prompt, *args.then]
    if any(not prompt.strip() for prompt in prompts):
        parser.error("prompts must not be blank")

    command = [
        *cli,
        "-p",
        "--verbose",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--permission-prompts",
        "none",
    ]
    if args.max_turns is not None:
        if args.max_turns < 1:
            parser.error("--max-turns must be positive")
        command.extend(["--max-turns", str(args.max_turns)])

    try:
        return run(command, prompts, args.output_format)
    except KeyboardInterrupt:
        return 130
    except (OSError, ValueError) as error:
        print(f"Prompt chain failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
