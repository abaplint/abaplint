/* eslint-disable @typescript-eslint/no-require-imports */
/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require("fs");
const path = require("path");

const FILENAME = "THIRD-PARTY-NOTICES.txt";
const SEPARATOR = "\n" + "-".repeat(80) + "\n\n";

function readPackage(dir) {
  const file = path.join(dir, "package.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined;
}

/** finds the package a bundled file belongs to, nested package.json files without name and version are skipped */
function findPackageDir(file) {
  let dir = path.dirname(file);
  while (dir !== path.dirname(dir)) {
    const pkg = readPackage(dir);
    if (pkg?.name && pkg.version) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return undefined;
}

/** node style lookup, does not use require.resolve() as "exports" can hide package.json */
function findDependencyDir(from, name) {
  let dir = from;
  while (true) {
    const candidate = path.join(dir, "node_modules", name);
    if (fs.existsSync(path.join(candidate, "package.json"))) {
      return fs.realpathSync(candidate);
    }
    if (dir === path.dirname(dir)) {
      return undefined;
    }
    dir = path.dirname(dir);
  }
}

function findLicenseFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true})
    .filter(f => f.isFile() && /^(licen[cs]e|copying|notice|third-?party-?notices)/i.test(f.name))
    .map(f => path.join(dir, f.name)).sort();
}

function readText(file) {
  return fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim();
}

function repositoryUrl(pkg) {
  return typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
}

/** some packages are published without their license file */
function findMissingLicense(dir, pkg) {
  // packages from the same repository have the same license
  if (pkg.name.startsWith("@") && repositoryUrl(pkg)) {
    for (const name of fs.readdirSync(path.dirname(dir)).sort()) {
      const sibling = path.join(path.dirname(dir), name);
      const other = readPackage(sibling);
      if (other && other.license === pkg.license && repositoryUrl(other) === repositoryUrl(pkg)) {
        const files = findLicenseFiles(sibling);
        if (files.length > 0) {
          return files.map(readText);
        }
      }
    }
  }

  // the standard text, the same as abaplint uses, with the author from package.json
  const author = typeof pkg.author === "string" ? pkg.author : pkg.author?.name;
  if (pkg.license === "MIT" && author) {
    const mit = readText(path.join(__dirname, "..", "LICENSE"));
    return ["The MIT License (MIT)\n\nCopyright (c) " + author + "\n\n" + mit.substring(mit.indexOf("Permission is hereby granted"))];
  }

  return [];
}

/** Webpack plugin, writes the licenses of the bundled packages to a file next to the bundle.
 *
 * Some packages are published prebuilt, with their own dependencies compiled in, which cannot be seen from
 * the webpack modules. So the runtime dependencies of the bundled packages are always listed too.
 *
 * Use "additional" for names of packages that are distributed without being part of the bundle. */
class ThirdPartyNotices {
  constructor({additional = []} = {}) {
    this.additional = additional;
  }

  apply(compiler) {
    const {Compilation, WebpackError, sources} = compiler.webpack;
    compiler.hooks.thisCompilation.tap("ThirdPartyNotices", (compilation) => {
      compilation.hooks.processAssets.tap({
        name: "ThirdPartyNotices",
        stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
      }, () => {
        const dirs = this.findBundled(compilation.modules);
        for (const name of this.additional) {
          const dir = findDependencyDir(compiler.context, name);
          if (dir === undefined) {
            throw new Error("ThirdPartyNotices: " + name + " not found");
          }
          dirs.add(dir);
        }
        const {text, problems} = this.build(dirs, compiler.context);
        for (const p of problems) {
          compilation.warnings.push(new WebpackError("ThirdPartyNotices: " + p));
        }
        compilation.emitAsset(FILENAME, new sources.RawSource(text));
      });
    });
  }

  findBundled(modules) {
    const dirs = new Set();
    for (const m of modules) {
      for (const file of [m, ...(m.modules || [])].map(x => x.resource?.split("?")[0])) {
        const dir = file && path.isAbsolute(file) ? findPackageDir(file) : undefined;
        if (dir) {
          dirs.add(dir);
        }
      }
    }
    return dirs;
  }

  build(bundled, root) {
    const problems = [];
    const found = new Map();
    const visited = new Set();
    const queue = [...bundled];

    while (queue.length > 0) {
      const dir = queue.pop();
      const pkg = readPackage(dir);
      if (visited.has(dir) || dir === root || pkg.name.startsWith("@abaplint/")) {
        continue; // abaplint itself is not third party
      }
      visited.add(dir);

      for (const name of Object.keys(pkg.dependencies || {})) {
        const dependency = findDependencyDir(dir, name);
        if (dependency) {
          queue.push(dependency);
        } else {
          problems.push(`${name}, dependency of ${pkg.name}, not found`);
        }
      }

      let texts = findLicenseFiles(dir).map(readText);
      if (texts.length === 0) {
        texts = findMissingLicense(dir, pkg);
      }
      const key = pkg.name + "@" + pkg.version;
      if (texts.length === 0) {
        problems.push(`${key}, no license file found`);
      }

      const license = typeof pkg.license === "string" ? pkg.license : "see below";
      const repository = repositoryUrl(pkg);
      found.set(key, [
        `${pkg.name} ${pkg.version}\nLicense: ${license}` + (repository ? `\nRepository: ${repository}` : ""),
        ...texts,
      ].join("\n\n") + "\n");
    }

    const intro = "This software includes the following third party packages, or parts of them.\n";
    const text = [intro, ...[...found.keys()].sort().map(k => found.get(k))].join(SEPARATOR);
    return {text, problems};
  }
}

module.exports = ThirdPartyNotices;
