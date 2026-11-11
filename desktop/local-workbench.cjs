/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");

function localWorkbenchEnabled(controlRoot) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(controlRoot, "config", "local-workbench.json"), "utf8"));
    return value.enabled === true;
  } catch { return false; }
}

module.exports = { localWorkbenchEnabled };
