/* Runs a learner's Python in the browser, off the main thread, so a runaway loop can be stopped. */
let py = null;
onmessage = async ({ data }) => {
  let stdout = "";
  try { if (!py) { const { loadPyodide } = await import(data.base + "pyodide.mjs"); py = await loadPyodide({ indexURL: data.base }); } }
  catch (e) { return postMessage({ loadError: String(e) }); }
  postMessage({ started: true });
  let crash = null;
  py.setStdout({ batched: s => { if (stdout.length < 8000) stdout += s + "\n"; } });
  try {
    py.FS.writeFile("job.json", data.job); py.FS.writeFile("solution.py", data.code); py.FS.writeFile("out.jsonl", "");
    const g = py.toPy({ __name__: "__main__" });
    py.runPython("import sys; sys.argv = ['driver.py', 'job.json', 'out.jsonl', 'solution.py']");
    try { py.runPython(data.driver, { globals: g }); } catch (e) { if (!/SystemExit/.test(e)) crash = String(e).split("\n").slice(-3).join("\n"); }
    const rows = py.FS.readFile("out.jsonl", { encoding: "utf8" }).split("\n").filter(Boolean).map(l => JSON.parse(l));
    g.destroy(); postMessage({ rows, stdout, crash });
  } catch (e) { postMessage({ rows: [], stdout, crash: "Your program crashed the browser's Python. Very deep recursion can do this." }); }
};
