/* Runs the Solidity compiler and the test engine off the main thread. */
let solc = null;
function load() {
  if (solc) return;
  importScripts("soljson.js", "forge-engine.js?v=12");
  const cw = Module.cwrap("solidity_compile", "string", ["string", "number", "number"]);
  solc = (inp) => cw(inp, 0, 0);
}
self.onmessage = (e) => {
  const d = e.data;
  if (!d || d.type !== "run") return;
  try {
    self.postMessage({ id: d.id, progress: solc ? "Compiling and running" : "Loading the compiler (first time only)" });
    load();
    const res = self.ForgeEngine.runFiles(solc, d.files, d.opts || {});
    self.postMessage({ id: d.id, res });
  } catch (err) {
    self.postMessage({ id: d.id, error: String((err && err.message) || err) });
  }
};
