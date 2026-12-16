/// <reference lib="webworker" />

interface WorkerRequest {
  id: number;
  code: string;
  maxSteps?: number;
}

let pyodideInstance: any = null;
let pyodideLoadPromise: Promise<any> | null = null;

async function getPyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodideLoadPromise) {
    pyodideLoadPromise = (async () => {
      // Load Pyodide ESM build from CDN inside dedicated Web Worker
      const pyodideMjsUrl = "https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.mjs";
      const mod: any = await import(/* @vite-ignore */ pyodideMjsUrl);
      const instance = await mod.loadPyodide({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.4/full/",
      });
      pyodideInstance = instance;
      return instance;
    })();
  }
  return pyodideLoadPromise;
}

const PYTHON_TRACER_HARNESS = `
import sys, io, json, inspect

def __inklab_run_trace(source_code, max_steps=500):
    steps = []
    stdout_buf = io.StringIO()
    old_stdout = sys.stdout
    sys.stdout = stdout_buf

    def serialize_obj(val, step_heap, depth=0):
        oid = hex(id(val))
        if oid in step_heap and depth > 0:
            return oid
        tname = type(val).__name__
        refs = []
        items = None
        entries = None
        if isinstance(val, (list, tuple, set)) and depth < 3:
            seq = list(val)[:30]
            items = [repr(x)[:140] for x in seq]
            for x in seq:
                refs.append(serialize_obj(x, step_heap, depth + 1))
        elif isinstance(val, dict) and depth < 3:
            pairs = list(val.items())[:20]
            items = [f"{repr(k)}: {repr(v)}"[:140] for k, v in pairs]
            entries = []
            for k, v in pairs:
                vid = serialize_obj(v, step_heap, depth + 1)
                refs.append(vid)
                entries.append({"keyRepr": repr(k)[:80], "valueId": vid})
        entry = {
            "id": oid,
            "type": tname,
            "repr": repr(val)[:140],
            "refs": refs,
        }
        if items is not None:
            entry["items"] = items
        if entries is not None:
            entry["entries"] = entries
        step_heap[oid] = entry
        return oid

    def collect_stack(frame):
        stack = []
        f = frame
        while f is not None:
            if f.f_code.co_filename == "<inklab>" and f.f_code.co_name != "__inklab_run_trace":
                stack.append(f)
            f = f.f_back
        stack.reverse()
        return stack

    def snap(lineno, frame, exc=None):
        if len(steps) >= max_steps:
            raise RuntimeError("MAX_STEPS_EXCEEDED")
        step_heap = {}
        stack = collect_stack(frame)
        frames = []
        for fr in stack:
            local_map = {}
            for k, v in list(fr.f_locals.items()):
                if k.startswith("__"):
                    continue
                if callable(v) and getattr(v, "__module__", "") == "builtins":
                    continue
                local_map[k] = serialize_obj(v, step_heap, 0)
            frames.append({
                "fnName": fr.f_code.co_name,
                "line": fr.f_lineno,
                "locals": local_map,
            })
        if not frames:
            local_map = {}
            for k, v in list(frame.f_locals.items()):
                if k.startswith("__"):
                    continue
                if callable(v) and getattr(v, "__module__", "") == "builtins":
                    continue
                local_map[k] = serialize_obj(v, step_heap, 0)
            frames.append({
                "fnName": frame.f_code.co_name,
                "line": lineno,
                "locals": local_map,
            })
        # Keep the frame line synchronized with the current traced line for the innermost entry
        frames[-1]["line"] = lineno
        steps.append({
            "stepIndex": len(steps),
            "lineNumber": lineno,
            "locals": frames[-1]["locals"],
            "frames": frames,
            "heap": step_heap,
            "stdout": stdout_buf.getvalue(),
            "exception": exc,
        })

    def tracer(frame, event, arg):
        if frame.f_code.co_filename != "<inklab>":
            return None
        if event == "line":
            snap(frame.f_lineno, frame)
        elif event == "exception":
            exc_type, exc_value, _tb = arg
            snap(frame.f_lineno, frame, f"{exc_type.__name__}: {exc_value}")
        return tracer

    ns = {"__name__": "__main__"}
    error_msg = None
    truncated = False
    try:
        compiled = compile(source_code, "<inklab>", "exec")
        sys.settrace(tracer)
        exec(compiled, ns, ns)
    except RuntimeError as re_err:
        if str(re_err) == "MAX_STEPS_EXCEEDED":
            truncated = True
            error_msg = f"Execution stopped after {max_steps} trace steps (step limit)."
        else:
            error_msg = f"{type(re_err).__name__}: {re_err}"
    except Exception as e:
        error_msg = f"{type(e).__name__}: {e}"
    finally:
        sys.settrace(None)
        sys.stdout = old_stdout

    return json.dumps({
        "steps": steps,
        "error": error_msg,
        "truncated": truncated,
        "engine": "pyodide"
    })
`;

let readySent = false;

// Boot Pyodide eagerly and notify the main thread once WASM is initialized.
void getPyodide()
  .then(() => {
    if (!readySent) {
      readySent = true;
      self.postMessage({ type: "ready" });
    }
  })
  .catch(() => {
    // Boot failures are surfaced when an execution request awaits getPyodide().
  });

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const { id, code, maxSteps = 500 } = ev.data;
  try {
    const pyodide = await getPyodide();
    if (!readySent) {
      readySent = true;
      self.postMessage({ type: "ready" });
    }
    pyodide.globals.set("__inklab_user_code", code);
    pyodide.globals.set("__inklab_max_steps", maxSteps);
    await pyodide.runPythonAsync(PYTHON_TRACER_HARNESS);
    const jsonResult: string = await pyodide.runPythonAsync(
      "__inklab_run_trace(__inklab_user_code, __inklab_max_steps)",
    );
    self.postMessage({ id, ok: true, result: JSON.parse(jsonResult) });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
