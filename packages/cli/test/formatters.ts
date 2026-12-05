import {expect} from "chai";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {xml2js} from "xml-js";
import {Issue, MemoryFile} from "@abaplint/core";
import {Checkstyle} from "../src/formatters/checkstyle";
import {Junit} from "../src/formatters/junit";

const message = `Empty tag(s) in ABAP Doc for method constructor ("! <P CLASS="SHORTTEXT SYNCHRONIZED"></P>) & more`;

function buildIssue(filename: string): Issue {
  return Issue.atRow(new MemoryFile(filename, "WRITE 'hello'."), 1, message, "abapdoc");
}

describe("XML formatters escape attribute values", () => {

  it("checkstyle", () => {
    const xml = new Checkstyle().output([buildIssue("zfoo.prog.abap")], 1);
    const parsed: any = xml2js(xml, {compact: true});
    expect(parsed.checkstyle.file.error._attributes.message).to.equal(message);
  });

  it("junit", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "abaplint-junit-"));
    const filename = path.join(dir, "zfoo.prog.abap");
    fs.writeFileSync(filename, "WRITE 'hello'.\n");
    try {
      const xml = new Junit().output([buildIssue(filename)], 1);
      const parsed: any = xml2js(xml, {compact: true});
      expect(parsed.testsuites.testsuite.testcase.failure._attributes.message).to.equal(message);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

});
