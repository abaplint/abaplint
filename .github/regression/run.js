'use strict';
const fs = require("fs");
const os = require("os");
const {pathToFileURL} = require("url");
const util = require("util");
const childProcess = require("child_process");

const exec = util.promisify(childProcess.exec);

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

// Dependencies used by many of the repos, these are cloned from GitHub once.
// Git matches the URLs by prefix, so dont add a repo if its name is the start of the name
// of another repo, eg. "open-abap/open-abap"
const mirrors = [
  "abaplint/deps",
  "abapGit/abapGit",
  "open-abap/open-abap-core",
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

const map = {};
for (const r of repos) { // keeps the order of the result table, the repos finish in random order
  map[r] = {};
}

async function lint(version, folder, configFile) {
  const output = folder + "_" + version + ".json";
  const start = new Date();
  // the exit code is non-zero if there are issues
  const {stderr} = await exec("node ./abaplint_" + version + "/cli.js " + configFile + " -f json > " + output + " || true",
                              {maxBuffer: Infinity});
  const end = new Date();
  return {start, end, stderr, issues: JSON.parse(fs.readFileSync(output, "utf-8"))};
}

async function runRepo(r) {
  await exec("git clone --quiet --depth=1 --recurse-submodules https://github.com/" + r + ".git", {maxBuffer: Infinity});

  const folder = r.split("/")[1];

  let configFile = folder + "/abaplint.json";
  if (fs.existsSync(configFile) === false) {
    configFile = folder + "/abaplint.jsonc";
  }

  // before and after run at the same time, so the load on the machine is the same for both runtimes
  const [before, after] = await Promise.all([
    lint("before", folder, configFile),
    lint("after", folder, configFile),
  ]);

  map[r].before_start = before.start;
  map[r].before_end = before.end;
  map[r].before = before.issues;
  map[r].after_start = after.start;
  map[r].after_end = after.end;
  map[r].after = after.issues;

  try {
    map[r].version = getVersion(fs.readFileSync(configFile).toString());
  } catch {
    map[r].version = "?";
  }

  // printed when done, so output from different repos is not mixed
  console.log("::group::" + r + "\n" + before.stderr + after.stderr + "\n::endgroup::");
}

// clones the mirrors, and makes all following git commands use them instead of GitHub
async function setupMirrors() {
  const folders = await Promise.all(mirrors.map(async (m) => {
    const folder = "mirrors/" + m + ".git";
    await exec("git clone --quiet --bare --depth=1 https://github.com/" + m + ".git " + folder);
    return folder;
  }));

  mirrors.forEach((m, i) => {
    // without ".git", so it matches URLs both with and without it
    const target = pathToFileURL(folders[i]).href.replace(/\.git$/, "");
    process.env["GIT_CONFIG_KEY_" + i] = "url." + target + ".insteadOf";
    process.env["GIT_CONFIG_VALUE_" + i] = "https://github.com/" + m;
  });
  process.env.GIT_CONFIG_COUNT = mirrors.length + "";
}

async function runAll() {
  // only on GitHub Actions, never change how git resolves URLs when running locally
  if (process.env.GITHUB_ACTIONS === "true") {
    await setupMirrors();
  }

  const queue = [...repos];
  const worker = async () => {
    while (queue.length > 0) {
      const r = queue.shift();
      try {
        await runRepo(r);
      } catch (error) {
        console.error("Failed: " + r);
        throw error;
      }
    }
  };
  // each repo uses two processes, before and after
  const workers = Math.max(1, Math.floor(os.availableParallelism() / 2));
  await Promise.all(Array.from({length: workers}, worker));
}

function report() {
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
}

runAll().then(report).catch((error) => {
  console.error(error);
  process.exit(1);
});
