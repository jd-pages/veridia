/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");

function localWorkbenchConfiguration(controlRoot, applicationRoot) {
  if (applicationRoot) {
    const portable = path.join(applicationRoot, "config", "local-workbench.json");
    if (fs.existsSync(portable)) {
      const value = JSON.parse(fs.readFileSync(portable, "utf8"));
      if (value.enabled === true && value.dataDirectory !== undefined) {
        if (typeof value.dataDirectory !== "string" || !path.isAbsolute(value.dataDirectory) ||
            !fs.existsSync(path.join(value.dataDirectory, "data", "veridia.db"))) {
          throw new Error("本机工作台数据目录无效，请保留原数据库并检查 local-workbench.json。");
        }
      }
      return { enabled: value.enabled === true, dataDirectory: value.enabled === true ? value.dataDirectory : undefined };
    }
  }
  try {
    const value = JSON.parse(fs.readFileSync(path.join(controlRoot, "config", "local-workbench.json"), "utf8"));
    return { enabled: value.enabled === true };
  } catch { return { enabled: false }; }
}

function localWorkbenchEnabled(controlRoot, applicationRoot) {
  return localWorkbenchConfiguration(controlRoot, applicationRoot).enabled;
}

module.exports = { localWorkbenchEnabled, localWorkbenchConfiguration };
