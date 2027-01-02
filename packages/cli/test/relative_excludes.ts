import {expect} from "chai";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {run} from "../src/index";
import {FileOperations} from "../src/file_operations";

describe("Excludes relative to the configuration folder", () => {
  let root: string;
  let project: string;

  function write(filename: string, contents = "WRITE 'hello'.\n") {
    fs.mkdirSync(path.dirname(filename), {recursive: true});
    fs.writeFileSync(filename, contents);
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "exclude (test) "));
    project = path.join(root, "project");
    write(path.join(project, "src", "zkeep.prog.abap"));
    write(path.join(project, "src", "legacy", "zold.prog.abap"));
    write(path.join(project, "src", "sub", "src", "legacy", "znested.prog.abap"));
    write(path.join(project, "lib", "src", "legacy", "zinside.prog.abap"));
    write(path.join(root, "abaplint-abc123", "src", "legacy", "zoutside.prog.abap"));
  });

  afterEach(() => {
    fs.rmSync(root, {recursive: true});
  });

  async function runConfig(global: any, rule: any = {}) {
    const config = path.join(project, "abaplint.json");
    write(config, JSON.stringify({
      global: {files: "/src/**/*.*", ...global},
      dependencies: [
        {folder: "/lib", files: "/src/**/*.*"},
        {folder: "/../abaplint-abc123", files: "/src/**/*.*"},
      ],
      syntax: {version: "v702", errorNamespace: "^Z"},
      rules: {line_length: {length: 5, ...rule}},
    }));
    const {reg, issues} = await run({configFilename: config, format: "total"});
    return {
      files: [...reg!.getObjects()].map(o => o.getName()).sort().join(","),
      issues: issues.map(i => path.basename(i.getFilename()).split(".")[0].toUpperCase()).sort().join(","),
    };
  }

  const ALL = "ZINSIDE,ZKEEP,ZNESTED,ZOLD,ZOUTSIDE";
  const absolute = () => FileOperations.absoluteFolder(project).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  describe("relative", () => {
    for (const pattern of ["^/src/legacy/", "^\\/SRC\\/legacy\\/", "^/src/legacy/zold\\.prog\\.abap$", "^/foo/|^/src/legacy/"]) {
      it("global exclude, only the project file, " + pattern, async () => {
        expect((await runConfig({exclude: [pattern]})).files).to.equal("ZINSIDE,ZKEEP,ZNESTED,ZOUTSIDE");
      });
    }

    it("global noIssues", async () => {
      expect(await runConfig({noIssues: ["^/src/legacy/"]})).to.deep.equal({files: ALL, issues: "ZKEEP,ZNESTED"});
    });

    it("global noIssues, object", async () => {
      const pattern = "^/src/legacy/";
      expect((await runConfig({noIssues: [{pattern}]})).issues).to.equal("ZKEEP,ZNESTED");
      expect((await runConfig({noIssues: [{pattern, except: ["line_length"]}]})).issues).to.equal("ZKEEP,ZNESTED,ZOLD");
    });

    it("rule exclude", async () => {
      expect((await runConfig({}, {exclude: ["^/src/legacy/"]})).issues).to.equal("ZKEEP,ZNESTED");
    });
  });

  describe("unchanged", () => {
    it("no patterns", async () => {
      expect(await runConfig({})).to.deep.equal({files: ALL, issues: "ZKEEP,ZNESTED,ZOLD"});
    });

    it("not anchored, also matches dependencies and nested folders", async () => {
      expect((await runConfig({exclude: ["/src/legacy/"]})).files).to.equal("ZKEEP");
    });

    it("absolute", async () => {
      expect((await runConfig({exclude: ["^" + absolute() + "/src/legacy/"]})).files).to.equal("ZINSIDE,ZKEEP,ZNESTED,ZOUTSIDE");
      expect((await runConfig({exclude: ["^" + absolute() + "/lib/"]})).files).to.equal("ZKEEP,ZNESTED,ZOLD,ZOUTSIDE");
    });

    it("dependency inside the configuration folder, not matched by the relative path", async () => {
      expect((await runConfig({exclude: ["^/lib/src/legacy/"]})).files).to.equal(ALL);
    });

    it("lookbehind, refuses the dependencies", async () => {
      const pattern = "(?<!/project/lib|/abaplint-[A-Za-z0-9]{6})/src/legacy/";
      expect((await runConfig({exclude: [pattern]})).files).to.equal("ZINSIDE,ZKEEP,ZOUTSIDE");
    });

    it("lookbehind, refuses the project", async () => {
      expect((await runConfig({exclude: ["(?<!/project)/src/legacy/"]})).files).to.equal("ZKEEP,ZOLD");
    });

    it("anchored, everything outside of the project", async () => {
      const pattern = "^/(?!" + absolute().substring(1) + "/)";
      expect((await runConfig({exclude: [pattern]})).files).to.equal("ZINSIDE,ZKEEP,ZNESTED,ZOLD");
    });

    it("anchored, not followed by a name", async () => {
      expect((await runConfig({exclude: ["^/[^/]+/legacy/"]})).files).to.equal(ALL);
    });
  });

});
