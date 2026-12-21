"""Exercise the CLI protocol offline using this file as the child process."""

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

import chain


def fake_cli(log, replies, status, *args):
    with open(log, "a", encoding="utf-8") as calls:
        print(json.dumps(args), file=calls, flush=True)
        replies = iter(json.loads(replies))
        for line in sys.stdin.buffer:
            print(json.dumps(json.loads(line)), file=calls, flush=True)
            reply = next(replies, None)
            if reply is None:
                break
            print('{"type":"system","subtype":"init"}')
            print('{"type":"assistant"}')
            print(reply if isinstance(reply, str) else json.dumps(reply), flush=True)
    return int(status)


OK = {"type": "result", "subtype": "success", "is_error": False, "result": "done"}


class ChainTest(unittest.TestCase):
    def invoke(self, replies, *args, status=0):
        with tempfile.TemporaryDirectory() as directory:
            log = Path(directory) / "calls"
            cli = (
                sys.executable,
                __file__,
                "--fake",
                str(log),
                json.dumps(replies),
                str(status),
            )
            out = io.StringIO()
            err = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = chain.main(list(args), cli=cli)
            lines = log.read_text(encoding="utf-8").splitlines()
        self.command, *messages = map(json.loads, lines)
        self.prompts = [item["message"]["content"] for item in messages]
        self.output = out.getvalue()
        self.error = err.getvalue()
        return code

    def test_one_process_preserves_prompt_boundaries_and_numbers_results(self):
        text = 'line 1\n"line 2" 🌱'
        code = self.invoke([OK, OK], text, "--then", "next", "--output-format", "json")
        self.assertEqual(code, 0)
        self.assertIn("-p", self.command)
        self.assertNotIn(text, self.command)
        self.assertEqual(self.prompts, [text, "next"])
        self.assertEqual(json.loads(self.output), [dict(OK, step=1), dict(OK, step=2)])

    def test_text_ignores_intermediate_events(self):
        self.assertEqual(self.invoke([OK, OK], "a", "--then", "b"), 0)
        self.assertEqual(self.output, "done\ndone\n")

    def test_error_flag_overrides_success_subtype(self):
        failure = dict(OK, is_error=True, result="API error")
        code = self.invoke(
            [OK, failure],
            "a",
            "--then",
            "b",
            "--then",
            "c",
            "--output-format",
            "stream-json",
        )
        self.assertNotEqual(code, 0)
        self.assertEqual(self.prompts, ["a", "b"])
        self.assertIn("Step 2", self.error)
        records = [json.loads(line) for line in self.output.splitlines()]
        self.assertEqual(records, [dict(OK, step=1), dict(failure, step=2)])

    def test_turn_limit_stops_the_chain_and_preserves_failure_in_json(self):
        failure = {"type": "result", "subtype": "error_max_turns", "is_error": True}
        code = self.invoke(
            [failure], "a", "--then", "b", "--max-turns", "1", "--output-format", "json"
        )
        self.assertNotEqual(code, 0)
        self.assertEqual(self.command[-2:], ["--max-turns", "1"])
        self.assertEqual(self.prompts, ["a"])
        self.assertEqual(json.loads(self.output), [dict(failure, step=1)])

    def test_only_explicit_success_advances(self):
        for reply in [
            dict(OK, subtype="error_during_execution"),
            {"type": "result", "subtype": "success"},
            {"type": "control_request"},
            "invalid JSON",
            "[]",
            None,
        ]:
            with self.subTest(reply=reply):
                self.assertNotEqual(self.invoke([reply], "a", "--then", "b"), 0)
                self.assertEqual(self.prompts, ["a"])
                self.assertIn("Step 1", self.error)

    def test_cli_exit_status_is_respected_after_a_result(self):
        self.assertEqual(self.invoke([OK], "hello", status=7), 7)

    def test_reject_invalid_requests_before_the_first_turn(self):
        for options in [["--then", " "], ["--max-turns", "0"], ["--th", "b"]]:
            with (
                self.subTest(options=options),
                contextlib.redirect_stderr(io.StringIO()),
            ):
                with self.assertRaises(SystemExit) as error:
                    chain.main(["a", *options], cli=("unused",))
                self.assertEqual(error.exception.code, 2)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--fake"]:
        sys.exit(fake_cli(*sys.argv[2:]))
    unittest.main()
