'use strict';
const fs = require("fs");
const childProcess = require("child_process");

const repos = [
  "ABAP-Logger/ABAP-Logger",
  "abap-observability-tools/abap-metrics-provider",
  "abap-openapi/abap-openapi",
  "abap2UI5/abap2UI5",
  "abap2xlsx/abap2xlsx",
  "abapGit/abapGit",
  "abapGit/background_modes",
  "abapGit/ci_tools",
  "abapGit/CI",
  "abapGit/performance-test",
  "abapify/assert",
  "abapify/fetch-cloud",
  "abapify/fetch",
  "abapify/throw",
  "abapinho/abapTimeMachine",
//  "abaplint/abaplint-sci-client",  its obsolete
  "abaplint/deps",
//  "dominikpanzer/cacamber-BDD-for-ABAP",
  "exercism/abap",
  "heliconialabs/abap-opentelemetry",
  "heliconialabs/abap-protobuf",
  "heliconialabs/abap-pulsar",
  "jrodriguez-rc/abap-tasks-tracker",
  "larshp/abap-sqlite",
  "larshp/abap-wasm",
  "larshp/abapGitServer",
  "larshp/abapNTLM",
  "larshp/abapOpenChecks",
  "larshp/abapPGP",
  "larshp/gg-gui",
  "larshp/rap_tutorial",
  "MagPasulke/abap-string-interpreter",
  "Marc-Bernard-Tools/MBT-Base",
  "Marc-Bernard-Tools/MBT-Command-Field",
  "Marc-Bernard-Tools/MBT-Icon-Browser",
  "Marc-Bernard-Tools/MBT-Listcube",
  "Marc-Bernard-Tools/MBT-Logical-Object-Lister",
  "Marc-Bernard-Tools/MBT-Transport-Request",
  "Kaszub09/abapEasyDev",
  "oisee/zork-abap",
  "oisee/zvdb",
  "open-abap/express-icf-shim",
  "open-abap/open-abap-adt",
  "open-abap/open-abap-bal",
//  "open-abap/open-abap-brf",   no files
  "open-abap/open-abap-cds",
  "open-abap/open-abap-ci",
  "open-abap/open-abap-core",
  "open-abap/open-abap-deprecated",
  "open-abap/open-abap-gui",
  "open-abap/open-abap-jobs",
  "open-abap/open-abap-lock",
  "open-abap/open-abap-mbc",
  "open-abap/open-abap-odata",
  "open-abap/open-abap-parallel",
  "open-abap/open-abap-pdf",
  "open-abap/open-abap-proxy",
  "open-abap/open-abap-rap",
  "open-abap/open-abap-rest",
  "open-abap/open-abap-sadl",
  "open-abap/open-abap-seo",
  "open-abap/open-abap-ssh",
  "open-abap/open-abap-xco",
  "open-abap/open-table-maintenance",
  "SAP/abap-file-formats-tools",
  "SAP/abap-file-formats",
  "sbcgua/abap-string-map",
  "sbcgua/ajson",
  "sbcgua/mockup_loader",
//  "sbcgua/text2tab",   https://github.com/sbcgua/text2tab/issues/45
  "Sumu-Ning/AES",
];

console.dir(repos);


// old format: "version": "v750"
// new format: "version": {"release": "v750", "language": "Normal"}
function getVersion(raw) {
  const match = raw.match(/"version"\s*:\s*(?:"([^"]+)"|\{([^}]*)\})/);
  if (match === null) {
    return "?";
  } else if (match[1] !== undefined) {
    return match[1].trim();
  }

  const release = match[2].match(/"release"\s*:\s*"([^"]+)"/);
  const language = match[2].match(/"language"\s*:\s*"([^"]+)"/);
  const parts = [];
  if (release) {
    parts.push(release[1].trim());
  }
  if (language) {
    parts.push(language[1].trim());
  }
  return parts.length > 0 ? parts.join(", ") : "?";
}

let map = {};
for (let r of repos) {
  map[r] = {};

  childProcess.execSync("git clone --depth=1 --recurse-submodules https://github.com/" + r + ".git");

  let folder = r.split("/")[1];

  let configFile = folder + "/abaplint.json";
  if (fs.existsSync(configFile) === false) {
    configFile = folder + "/abaplint.jsonc";
  }

  map[r].before_start = new Date();
  childProcess.execSync("node ./abaplint_before/cli.js " + configFile + " -f json > output.json || true");
  map[r].before_end = new Date();
  map[r].before = JSON.parse(fs.readFileSync("output.json", "utf-8"));

  map[r].after_start = new Date();
  childProcess.execSync("node ./abaplint_after/cli.js " + configFile + " -f json > output.json || true");
  map[r].after_end = new Date();
  map[r].after = JSON.parse(fs.readFileSync("output.json", "utf-8"));

  try {
    map[r].version = getVersion(fs.readFileSync(configFile).toString());
  } catch {
    map[r].version = "?";
  }
}

let issues = "";
let comment = "Regression test results:\n";

comment += "| Repository | Issues | Runtime | Target Version |\n";
comment += "| :--- | :--- | :--- | :--- |\n";
for (let name in map) {
  const link = "[" + name + "](https://github.com/" + name + ")"
  // todo, this assumes the array content is the same
  if (map[name].before.length === map[name].after.length) {
    comment += "| " + link + "| :green_circle: ";
  } else if (map[name].before.length > map[name].after.length) {
    comment += "| " + link + "| :yellow_circle: ";
  } else {
    comment += "| " + link + "| :red_circle:";
  }

  let runtimeBefore = Math.ceil( ( map[name].before_end - map[name].before_start ) / 1000);
  let runtimeAfter = Math.ceil( ( map[name].after_end - map[name].after_start ) / 1000);
  let runtimeIcon = Math.abs(runtimeBefore - runtimeAfter) > 2 ? ":yellow_circle:" : ":green_circle:";
  let runtimeInfo = runtimeIcon + " " + runtimeBefore + "s -> " + runtimeAfter + "s";
  comment += " " + map[name].before.length + " -> " + map[name].after.length + "| " + runtimeInfo + " | ";

  comment += map[name].version.trim() + " |\n";

  for (const i of map[name].after) {
    if (issues.length > 20000) { // keep the comment at a reasonable size
      continue;
    }
    console.log(i.file);
    let urlFile = i.file.split("/").splice(5).join("/");
    let url = "https://github.com/" + name + "/blob/main/" + urlFile.replace(/#/g, "%23") + "#L" + i.start.row;
    i.description = i.description.replace(/~/g, "\\~");
    i.description = i.description.replace(/</g, "\\<");
    i.description = i.description.replace(/>/g, "\\>");
    issues += "[`" + urlFile + ":" + i.start.row + "`](" + url + "): " + i.description + "(" + i.key + ")\n"
  }
}
comment += "\n" + issues;
comment += "\nUpdated: " + new Date().toISOString() + "\n";
comment += "\nSHA: " + process.env.GITHUB_SHA + "\n";

console.dir(comment);

fs.writeFileSync("comment-body.txt", comment);
