import type { Row } from '../content/types'

export interface TestResult { call: string; expected: string; got: string; ok: boolean }
export interface RunResult { ok: boolean; stdout: string; error: string | null; tests: TestResult[] }

/** Python side, shared by the browser worker and the content tests. */
export const PY_HARNESS = `
import json, io, sys, contextlib, traceback

# Kept aside: the learner's code shares this interpreter and may replace them.
_ztb_dumps, _ztb_loads, _ztb_limit = json.dumps, json.loads, sys.getrecursionlimit()

def _ztb_run(code, tests_json, max_steps=0):
    ns = {"__name__": "__main__"}
    out = io.StringIO()
    res = {"stdout": "", "error": None, "tests": []}
    steps = [0]
    def tracer(frame, event, arg):
        steps[0] += 1
        if steps[0] > max_steps:
            raise TimeoutError("trop d'etapes")
        return tracer
    def describe(e):
        line = None
        if isinstance(e, SyntaxError):
            line = e.lineno
        for f in traceback.extract_tb(e.__traceback__):
            if f.filename == "<code>":
                line = f.lineno
        where = f" (ligne {line})" if line else ""
        try:
            text = str(e.msg if isinstance(e, SyntaxError) else e)
        except BaseException:
            text = "message illisible"
        return f"{type(e).__name__}: {text}{where}"[:600]
    if max_steps:
        sys.settrace(tracer)
    try:
        with contextlib.redirect_stdout(out):
            try:
                exec(compile(code, "<code>", "exec"), ns)
            except BaseException as e:
                res["error"] = describe(e)
            else:
                for t in _ztb_loads(tests_json):
                    expected = eval(t["expected"], {})
                    row = {"call": t["call"], "expected": repr(expected), "got": "", "ok": False}
                    try:
                        got = eval(t["call"], ns)
                        row["got"] = repr(got)[:300]
                        row["ok"] = bool(got == expected)
                    except BaseException as e:
                        row["got"] = describe(e)
                    res["tests"].append(row)
                    if max_steps and steps[0] > max_steps:
                        break  # Python drops the tracer once it has raised: later calls would run unbounded
    finally:
        sys.settrace(None)
        sys.setrecursionlimit(_ztb_limit)
    res["stdout"] = out.getvalue()[:4000]
    return _ztb_dumps(res)
`

export function finish(raw: Omit<RunResult, 'ok'>): RunResult {
  return { ...raw, ok: raw.error === null && raw.tests.every((t) => t.ok) }
}

const cell = (v: unknown) => (typeof v === 'number' ? Number(v.toFixed(6)) : typeof v === 'bigint' ? Number(v) : v)

export function sameRows(got: unknown[][], expected: Row[], ordered: boolean): boolean {
  const norm = (rows: unknown[][]) => {
    const out = rows.map((r) => JSON.stringify(r.map(cell)))
    return ordered ? out : out.sort()
  }
  return JSON.stringify(norm(got)) === JSON.stringify(norm(expected))
}
