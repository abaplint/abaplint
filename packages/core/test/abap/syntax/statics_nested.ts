import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

function run(statements: string): string[] {
  const code = `REPORT zfoobar.
TYPES: BEGIN OF ty_inc,
         x TYPE i,
       END OF ty_inc.
FORM foo.
${statements}
ENDFORM.`;
  const reg = new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
  return reg.findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

const NESTED = `
  STATICS: BEGIN OF a,
             b TYPE i,
             BEGIN OF c,
               d TYPE i,
               BEGIN OF e,
                 f TYPE string,
               END OF e,
             END OF c,
             g TYPE i,
           END OF a.`;

describe("syntax, structure inside a structure declared with STATICS", () => {

  const valid: {name: string, code: string}[] = [
    {name: "components on all levels", code: NESTED + `
  a-b = 1.
  a-c-d = 2.
  a-c-e-f = |a|.
  a-g = 3.`},
    {name: "not chained", code: `
  STATICS BEGIN OF a.
  STATICS BEGIN OF c.
  STATICS d TYPE i VALUE 2.
  STATICS END OF c.
  STATICS END OF a.
  a-c-d = 2.`},
    {name: "in a table with header line", code: `
  STATICS: BEGIN OF a OCCURS 5,
             BEGIN OF c,
               d TYPE i,
             END OF c,
           END OF a.
  a-c-d = 2.
  APPEND a.`},
    {name: "INCLUDE TYPE in the nested structure", code: `
  STATICS BEGIN OF a.
  STATICS BEGIN OF c.
  INCLUDE TYPE ty_inc.
  STATICS END OF c.
  STATICS END OF a.
  a-c-x = 2.`},
    {name: "INCLUDE TYPE in front of the nested structure", code: `
  STATICS BEGIN OF a.
  INCLUDE TYPE ty_inc.
  STATICS BEGIN OF c.
  STATICS d TYPE i.
  STATICS END OF c.
  STATICS END OF a.
  a-c-d = a-x.`},
    {name: "same name as the outer structure", code: `
  STATICS: BEGIN OF a,
             BEGIN OF a,
               d TYPE i,
             END OF a,
           END OF a.
  a-a-d = 2.`},
  ];

  for (const t of valid) {
    it("valid, " + t.name, () => {
      expect(run(t.code)).to.deep.equal([]);
    });
  }

  it("unknown component of the nested structure", () => {
    expect(run(NESTED + "\n  a-c-nope = 2.")).to.deep.equal([`Component "nope" not found in structure`]);
  });

  it("component of the nested structure is not a component of the outer one", () => {
    expect(run(NESTED + "\n  a-d = 2.")).to.deep.equal([`Component "d" not found in structure`]);
  });

  it("END OF of the nested structure is missing", () => {
    expect(run(`
  STATICS: BEGIN OF a,
             BEGIN OF c,
               d TYPE i,
           END OF a.`)).to.deep.equal(["Expected ENDFORM"]);
  });

  it("DATA inside STATICS is still not accepted", () => {
    expect(run(`
  STATICS BEGIN OF a.
  DATA d TYPE i.
  STATICS END OF a.`)).to.deep.equal(["Expected ENDFORM"]);
  });

});
