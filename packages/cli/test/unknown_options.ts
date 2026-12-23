import {expect} from "chai";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {run} from "../src";

describe("unknown rule options", () => {
  let dir: string;
  let stderr: string;
  const originalWrite = process.stderr.write;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "abaplint-test-"));
    fs.mkdirSync(path.join(dir, "src"));
    fs.writeFileSync(path.join(dir, "src", "zfoo.prog.abap"), "WRITE 'hello'.\n");
    stderr = "";
  });

  afterEach(() => {
    fs.rmSync(dir, {recursive: true, force: true});
  });

  async function lint(rules: object) {
    const configFilename = path.join(dir, "abaplint.json");
    fs.writeFileSync(configFilename, JSON.stringify({
      global: {files: "/src/**/*.*"},
      syntax: {version: "v702", errorNamespace: "^Z"},
      rules,
    }));
    process.stderr.write = ((text: string) => {
      stderr += text;
      return true;
    }) as typeof process.stderr.write;
    try {
      return await run({configFilename, format: "json"});
    } finally {
      process.stderr.write = originalWrite;
    }
  }

  it("are named on stderr, without an issue and not in the output", async () => {
    const {output, issues} = await lint({"avoid_use": {"execSQL": true, "typoOption": 1}});
    expect(stderr).to.include(`Unknown option "execSQL" in the configuration of rule "avoid_use" is ignored` +
      `, it is an option of rule "dangerous_statement"\n`);
    expect(stderr).to.include(`Unknown option "typoOption" in the configuration of rule "avoid_use" is ignored\n`);
    expect(issues.length).to.equal(0);
    expect(JSON.parse(output)).to.deep.equal([]);
  });

  it("an unknown rule is named on stderr, without an issue and not in the output", async () => {
    const {output, issues} = await lint({"avoid_use": true, "typo_rule": true, "removed_rule": false});
    expect(stderr).to.include(`Unknown rule "typo_rule" in the configuration is ignored\n`);
    expect(stderr).to.not.include("removed_rule");
    expect(issues.length).to.equal(0);
    expect(JSON.parse(output)).to.deep.equal([]);
  });

  it("nothing is written when all options are known", async () => {
    await lint({"avoid_use": {"define": true, "exclude": [], "severity": "Error"}});
    expect(stderr).to.include("Using config");
    expect(stderr).to.not.include("Unknown");
  });
});
