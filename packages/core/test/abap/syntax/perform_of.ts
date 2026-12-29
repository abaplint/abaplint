import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {LanguageServer} from "../../../src";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const NOT_NUMERIC = "PERFORM ... OF, the position must be numeric";

function build(perform: string): string {
  return `REPORT zfoobar.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA a TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
${perform}
FORM foo.
ENDFORM.
FORM bar.
ENDFORM.
FORM using.
ENDFORM.
FORM par USING p TYPE i.
ENDFORM.
FORM tabp TABLES p.
ENDFORM.`;
}

function run(perform: string, keys = KEYS): string[] {
  const reg = new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", build(perform))).parse();
  return reg.findIssues().filter(i => keys.has(i.getKey())).map(i => i.getMessage());
}

describe("syntax, PERFORM n OF subr1 subr2 ...", () => {

  const valid: {name: string, code: string}[] = [
    {name: "variable", code: `DATA i TYPE i VALUE 1.\nPERFORM i OF foo bar.`},
    {name: "literal", code: `PERFORM 1 OF foo bar.`},
    {name: "negative literal", code: `PERFORM -1 OF foo bar.`},
    {name: "more than the number of names", code: `PERFORM 3 OF foo bar.`},
    {name: "text literal", code: `PERFORM '1' OF foo bar.`},
    {name: "system field", code: `PERFORM sy-index OF foo bar.`},
    {name: "constant", code: `CONSTANTS k TYPE i VALUE 1.\nPERFORM k OF foo bar.`},
    {name: "static attribute", code: `PERFORM lcl=>a OF foo bar.`},
    {name: "component", code: `DATA: BEGIN OF s, n TYPE i, END OF s.\nPERFORM s-n OF foo bar.`},
    {name: "field symbol", code: `FIELD-SYMBOLS <i> TYPE i.\nPERFORM <i> OF foo bar.`},
    {name: "generic field symbol", code: `FIELD-SYMBOLS <a> TYPE any.\nPERFORM <a> OF foo bar.`},
    {name: "dereference", code: `DATA ref TYPE REF TO i.\nPERFORM ref->* OF foo bar.`},
    {name: "substring", code: `DATA c TYPE c LENGTH 5.\nPERFORM c+1(1) OF foo bar.`},
    {name: "string", code: `DATA str TYPE string.\nPERFORM str OF foo bar.`},
    {name: "n", code: `DATA num TYPE n LENGTH 2.\nPERFORM num OF foo bar.`},
    {name: "p with decimals", code: `DATA p TYPE p LENGTH 5 DECIMALS 2.\nPERFORM p OF foo bar.`},
    {name: "x", code: `DATA x TYPE x LENGTH 1.\nPERFORM x OF foo bar.`},
    {name: "d", code: `DATA d TYPE d.\nPERFORM d OF foo bar.`},
    {name: "one name", code: `PERFORM 1 OF foo.`},
    {name: "the same name twice", code: `PERFORM 1 OF foo foo.`},
    {name: "FORM with the name of an addition", code: `PERFORM 1 OF foo using.`},
  ];
  for (const t of valid) {
    it("valid, " + t.name, () => {
      expect(run(t.code)).to.deep.equal([]);
    });
  }

  const invalid: {name: string, code: string, expected: string[]}[] = [
    {name: "unknown variable", code: `PERFORM nope OF foo bar.`, expected: [`"nope" not found, findTop`]},
    {name: "a FORM as position", code: `PERFORM foo OF foo bar.`, expected: [`"foo" not found, findTop`]},
    {name: "a FORM of another program as position", code: `PERFORM foo(zfoo) OF foo bar.`,
      expected: [`"foo" not found, findTop`, `"zfoo" not found, findTop`]},
    {name: "first FORM unknown", code: `PERFORM 1 OF nope bar.`, expected: [`FORM definition "nope" not found`]},
    {name: "last FORM unknown", code: `PERFORM 1 OF foo nope.`, expected: [`FORM definition "nope" not found`]},
    {name: "both unknown", code: `PERFORM 1 OF nope1 nope2.`,
      expected: [`FORM definition "nope1" not found`, `FORM definition "nope2" not found`]},
    {name: "FORM with USING", code: `PERFORM 1 OF foo par.`,
      expected: ["PERFORM, expected 1 USING/CHANGING parameters, found 0"]},
    {name: "FORM with TABLES", code: `PERFORM 1 OF tabp foo.`,
      expected: ["PERFORM, expected 1 TABLES parameters, found 0"]},
    {name: "no additions after the list", code: `PERFORM 1 OF foo bar IF FOUND.`,
      expected: [`FORM definition "IF" not found`, `FORM definition "FOUND" not found`]},
    {name: "internal table", code: `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.\nPERFORM tab OF foo bar.`,
      expected: [NOT_NUMERIC]},
    {name: "object reference", code: `DATA obj TYPE REF TO lcl.\nPERFORM obj OF foo bar.`, expected: [NOT_NUMERIC]},
    {name: "data reference", code: `DATA ref TYPE REF TO i.\nPERFORM ref OF foo bar.`, expected: [NOT_NUMERIC]},
    {name: "structure", code: `DATA: BEGIN OF s, n TYPE i, END OF s.\nPERFORM s OF foo bar.`, expected: [NOT_NUMERIC]},
    {name: "utclong", code: `DATA ut TYPE utclong.\nPERFORM ut OF foo bar.`, expected: [NOT_NUMERIC]},
  ];
  for (const t of invalid) {
    it("invalid, " + t.name, () => {
      expect(run(t.code)).to.deep.equal(t.expected);
    });
  }

  it("the position is a use of the variable", () => {
    const issues = run(`DATA pos TYPE i VALUE 1.\nPERFORM pos OF foo bar.`, new Set(["unused_variables"]));
    expect(issues.filter(i => i.includes("pos"))).to.deep.equal([]);
  });

  it("each name is a reference to its FORM", () => {
    const file = new MemoryFile("zfoobar.prog.abap", build(`PERFORM 1 OF foo bar.`));
    const reg = new Registry(Config.getDefault()).addFile(file).parse();
    const lines = [`foo`, `bar`].map(name => {
      const character = `PERFORM 1 OF foo bar.`.indexOf(name) + 1;
      return new LanguageServer(reg).gotoDefinition({
        textDocument: {uri: file.getFilename()},
        position: {line: 7, character},
      })?.range.start.line;
    });
    expect(lines).to.deep.equal([8, 10]);
  });

});
