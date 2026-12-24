import {Config} from "@abaplint/core";

/** "^/" followed by a name, at the start of the regex or of a "|" branch. What follows is deliberately limited to
 * a name: "^/(?!foo/)" or "^/[^/]+/" are written for absolute paths, and would match nearly everything below a folder */
const ANCHORED = /(?<=^|\|)\^(?=\\?\/(?:\w|\\\.))/g;

/** The filenames in the registry are absolute, while "global.files" is relative to the folder of the configuration.
 * Returns a copy of the configuration, where the filename patterns which start with "^/" also match relative to
 * the folder. The original patterns are kept, so everything matched without this is still matched
 * @param folder absolute, in the same form as the filenames */
export function addRelativeExcludes(config: Config, folder: string): Config {
  const prefix = "^" + folder.replace(/\/$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const relative = (pattern: string) => pattern.replace(ANCHORED, () => prefix);
  const expand = (patterns: string[]) => [...new Set(patterns.concat(patterns.map(relative)))];

  const ret = new Config(JSON.stringify(config.get()));
  const global = ret.getGlobal();
  if (global.exclude) {
    global.exclude = expand(global.exclude);
  }
  if (global.noIssues) {
    global.noIssues = global.noIssues.concat(global.noIssues.map(n => {
      return typeof n === "string" ? relative(n) : {...n, pattern: relative(n.pattern)};
    }));
  }
  for (const rule of Object.values<any>(ret.get().rules ?? {})) {
    if (Array.isArray(rule?.exclude)) {
      rule.exclude = expand(rule.exclude);
    }
  }
  return ret;
}
