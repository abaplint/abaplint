import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";

function run(abap: string, rules: string[] = ["check_syntax", "parser_error"], version = Version.v758): string[] {
  const config = Config.getDefault(version).get();
  config.rules = {};
  for (const r of rules) {
    config.rules[r] = true;
  }
  const reg = new Registry(new Config(JSON.stringify(config))).addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  return reg.findIssues().map(i => i.getMessage());
}

describe("syntax, variables with a dash in the name", () => {
  const ok: {name: string, abap: string}[] = [
    {name: "offset and length", abap: `
DATA: wa-num(12) TYPE c.
wa-num = '1'.
wa-num+2(10) = '1'.
wa-num+2 = '1'.
wa-num(2) = '1'.
wa-num(*) = '1'.`},
    {name: "offset and length of a structure component", abap: `
DATA: BEGIN OF wa, num TYPE c LENGTH 12, END OF wa.
wa-num+2(10) = '1'.`},
    {name: "inline", abap: `
DATA(lv-a) = 'X'.
WRITE lv-a.
CLEAR lv-a.`},
    {name: "inline, two dashes", abap: `
DATA(lv-a-b) = 2.
lv-a-b = lv-a-b + 1.`},
    {name: "inline, FINAL", abap: `
FINAL(lv-a) = 2.
WRITE lv-a.`},
    {name: "inline, same first part", abap: `
DATA(lv-a) = 2.
DATA(lv-b) = 3.
WRITE: / lv-a, lv-b.`},
    {name: "inline, LOOP", abap: `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
LOOP AT tab INTO DATA(ls-row).
  WRITE ls-row.
ENDLOOP.`},
    {name: "inline, CATCH", abap: `
TRY.
    WRITE 'a'.
  CATCH cx_root INTO DATA(lx-err).
    WRITE lx-err->get_text( ).
ENDTRY.`},
    {name: "field named data, the length is a structure component", abap: `
DATA data TYPE c LENGTH 10.
DATA: BEGIN OF wa, len TYPE i VALUE 2, END OF wa.
data(wa-len) = 'ab'.`},
    {name: "field named data, the length has a dash in its name", abap: `
DATA data TYPE c LENGTH 10.
DATA wa-len TYPE i VALUE 2.
data(wa-len) = 'ab'.`},
  ];
  for (const t of ok) {
    it("ok, " + t.name, () => {
      expect(run(t.abap)).to.deep.equal([]);
    });
  }

  it("error, offset and length outside of the field", () => {
    expect(run(`
DATA: wa-num(12) TYPE c.
wa-num+2(11) = '1'.`).length).to.equal(1);
  });

  it("error, inline name too long", () => {
    const issues = run(`DATA(lv-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa) = 2.`);
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.include("too long, lv-aaa");
  });

  it("error, not declared", () => {
    expect(run(`
DATA(lv-a) = 2.
CLEAR lv-b.`)).to.deep.equal([`"lv" not found, Target`]);
  });

  it("variables in the offset and length are used", () => {
    expect(run(`
DATA wa-num(12) TYPE c.
DATA off TYPE i.
DATA len TYPE i.
wa-num+off(len) = '1'.
WRITE wa-num.`, ["unused_variables"])).to.deep.equal([]);
  });

  it("inline, unused", () => {
    const issues = run(`DATA(lv-a) = 2.`, ["unused_variables"]);
    expect(issues.length).to.equal(1);
    expect(issues[0].toLowerCase()).to.include("lv-a");
  });
});

describe("rules, inline declarations with a dash in the name", () => {
  it("no quick fixes replacing only the first part of the name", () => {
    expect(run(`
FORM foo USING pv_i TYPE i CHANGING cv_r TYPE i.
  DATA(lv-a) = pv_i.
  cv_r = lv-a.
ENDFORM.`, ["unnecessary_copy", "copy_chain", "single_use_expression_temp"])).to.deep.equal([]);
  });

  it("downport, the full name is outlined", () => {
    const config = Config.getDefault(Version.v702).get();
    config.rules = {downport: true};
    const reg = new Registry(new Config(JSON.stringify(config)))
      .addFile(new MemoryFile("zfoobar.prog.abap", `DATA(lv-a) = 1 + 2.`)).parse();
    const issues = reg.findIssues();
    expect(issues.length).to.equal(1);
    expect(JSON.stringify(issues[0].getDefaultFix())).to.include("DATA lv-a TYPE i.");
  });
});

describe("syntax, IMPORT with short and long parameters", () => {
  it("ok", () => {
    expect(run(`
DATA a TYPE c.
DATA b TYPE c.
DATA c TYPE c.
IMPORT a b TO c FROM MEMORY ID 'X'.`)).to.deep.equal([]);
  });

  it("error, short parameter not found", () => {
    expect(run(`
DATA c TYPE c.
IMPORT a b TO c FROM MEMORY ID 'X'.`)).to.deep.equal([`"a" not found, Target`]);
  });
});
