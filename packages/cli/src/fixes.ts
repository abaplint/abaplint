import {Issue, IRegistry, Edits, IEdit, RulesRunner, ABAPObject, IConfiguration} from "@abaplint/core";
import {PartialFS} from "./partial_fs";

/** the rule keys of --fix-rules, "a, b" => ["a", "b"]
 *  throws if a key is not a rule that is enabled in the configuration, as its quick fixes would never be applied */
export function parseFixRules(input: string, config: IConfiguration): string[] {
  const keys = input.split(",").map(k => k.trim()).filter(k => k !== "");
  if (keys.length === 0) {
    throw new Error("--fix-rules: no rule specified, expected a comma separated list of rule keys");
  }
  const enabled = new Set(config.getEnabledRules().map(r => r.getMetadata().key));
  const unknown = keys.filter(k => enabled.has(k) === false);
  if (unknown.length > 0) {
    throw new Error("--fix-rules: not a rule enabled in the configuration: " + unknown.join(", "));
  }
  return keys;
}

export class ApplyFixes {
  private readonly changedFiles: Set<string> = new Set<string>();

  // Strategy:
  // Execute one rule at a time and apply fixes for that rule
  // Some rules are quite expensive to initialize(like downport),
  // so running all rules every time is expensive.
  // "rules": apply the quick fixes of these rule keys only, default is all enabled rules
  public async applyFixes(reg: IRegistry, fs: PartialFS, extra?: {quiet?: boolean, extraInfo?: boolean, rules?: readonly string[]}) {
    let iteration = 0;
    this.changedFiles.clear();
    const MAX_ITERATIONS = 50000;

    const objects = new RulesRunner(reg).objectsToCheck(reg.getObjects());
    const only = extra?.rules;
    const rules = reg.getConfig().getEnabledRules().filter(r => only === undefined || only.includes(r.getMetadata().key));

    while (iteration <= MAX_ITERATIONS) {
      let changed = 0;
      for (const rule of rules) {
        while (iteration <= MAX_ITERATIONS) {
          const before = Date.now();

          rule.initialize(reg);
          let issues: Issue[] = [];
          for (const obj of objects) {
            issues.push(...rule.run(obj));
          }
          issues = new RulesRunner(reg).excludeIssues(issues);

          iteration++;
          const applied = this.applyList(issues, reg);
          const appliedCount = applied.files.length;
          const runtime = Date.now() - before;
          if (extra?.quiet !== true) {
            process.stderr.write(`\tIteration ${iteration.toString().padStart(3, " ")}, ${
              appliedCount.toString().padStart(3, " ")} fixes applied, ${
              runtime.toString().padStart(4, " ")}ms, rule ${rule.getMetadata().key}\n`);
            if (extra?.extraInfo === true) {
              for (const i of applied.appliedIssues) {
                process.stderr.write("\t\t" + i.getKey() + ": " + i.getMessage() + "\n");
              }
            }
          }
          if (appliedCount > 0) {
            changed += appliedCount;
            const before = Date.now();
            reg.parse();
            const runtime = Date.now() - before;
            if (extra?.quiet !== true) {
              process.stderr.write(`\tParse, ${runtime}ms\n`);
            }
          } else {
            break;
          }
        }
      }
      if (changed === 0) {
        break;
      }
    }

    this.writeChangesToFS(fs, reg);

    this.clearSyntaxCache(reg);
  }

///////////////////////////////////////////////////

  private clearSyntaxCache(reg: IRegistry) {
    for (const obj of reg.getObjects()) {
      if (obj instanceof ABAPObject) {
        obj.setDirty();
      }
    }
  }

  private writeChangesToFS(fs: PartialFS, reg: IRegistry) {
    for (const filename of this.changedFiles.values()) {
      const file = reg.getFileByName(filename);
      if (file === undefined) {
        continue;
      }
      fs.writeFileSync(file.getFilename(), file.getRaw());
    }
  }

  private possibleOverlap(edit: IEdit, list: IEdit[]): boolean {
  // only checks if the edits have changes in the same rows
    for (const e of list) {
      for (const file1 of Object.keys(e)) {
        for (const file2 of Object.keys(edit)) {
          if (file1 === file2) {
            for (const list1 of e[file1]) {
              for (const list2 of edit[file2]) {
                if (list2.range.start.getRow() <= list1.range.start.getRow()
                    && list2.range.end.getRow() >= list1.range.start.getRow()) {
                  return true;
                }
                if (list2.range.start.getRow() <= list1.range.end.getRow()
                    && list2.range.end.getRow() >= list1.range.end.getRow()) {
                  return true;
                }
              }
            }
          }
        }
      }
    }
    return false;
  }

  private applyList(issues: readonly Issue[], reg: IRegistry): {files: string[], appliedIssues: Issue[]} {
    const edits: IEdit[] = [];
    const appliedIssues: Issue[] = [];

    for (const i of issues) {
      const edit = i.getDefaultFix();
      if (edit === undefined) {
        continue;
      } else if (this.possibleOverlap(edit, edits) === true) {
        continue;
      }

      appliedIssues.push(i);
      edits.push(edit);
    }

    /*
    if (edits.length > 0) {
      console.log("EDITS:");
      for (const e of edits) {
        for (const filename of Object.keys(e)) {
          console.log("\t" + filename);
          for (const i of e[filename]) {
            console.dir(i.range);
            console.dir(i.newText);
          }
        }
      }
    }
    */

    const changed = Edits.applyEditList(reg, edits);

    for (const filename of changed) {
      this.changedFiles.add(filename);
    }

    return {
      files: changed,
      appliedIssues: appliedIssues,
    };
  }

}