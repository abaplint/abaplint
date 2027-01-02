import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES n2 TYPE n LENGTH 2.
TYPES n8 TYPE n LENGTH 8.
DATA: BEGIN OF s3, a TYPE c LENGTH 1, b TYPE c LENGTH 2, END OF s3.
DATA: BEGIN OF s8, a TYPE n LENGTH 4, b TYPE c LENGTH 4, END OF s8.
DATA: BEGIN OF mixed, a TYPE c LENGTH 1, i TYPE i, END OF mixed.
DATA: BEGIN OF hexstruc, a TYPE x LENGTH 2, END OF hexstruc.
DATA: BEGIN OF deep, a TYPE string, END OF deep.
DATA: BEGIN OF work, n TYPE n8, n2 TYPE n2, END OF work.
DATA num TYPE n8.
DATA num2 TYPE n2.
DATA txt2 TYPE c LENGTH 2.
DATA txt TYPE c LENGTH 10.
DATA dat TYPE d.
DATA tim TYPE t.
DATA str TYPE string.
DATA int TYPE i.
DATA ref TYPE REF TO n8.
DATA tabn8 TYPE STANDARD TABLE OF n8.
DATA tabn2 TYPE STANDARD TABLE OF n2.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <p> TYPE p.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <cseq> TYPE csequence.
FIELD-SYMBOLS <xseq> TYPE xsequence.
FIELD-SYMBOLS <num> TYPE numeric.
FIELD-SYMBOLS <c2> LIKE txt2.
FIELD-SYMBOLS <n2> TYPE n2.
FIELD-SYMBOLS <n8> TYPE n8.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

const mismatch = "PERFORM parameter type not compatible, p";
const generic = ["<c>", "<n>", "<x>", "<p>", "<any>", "<simple>", "<clike>", "<cseq>", "<xseq>", "<num>"];

describe("syntax, PERFORM, elementary actual parameter for a parameter typed with STRUCTURE", () => {

  // [structure, actual parameters]
  const ok: [string, string[]][] = [
    ["s3", ["num", "txt", "dat", "tim", "work-n", "ref->*", "<n8>", ...generic]],
    ["s8", ["num", "txt", "dat", "work-n", "ref->*", "<n8>", ...generic]],
    ["mixed", generic],
    ["hexstruc", generic],
    ["deep", generic],
  ];

  const errors: [string, string[]][] = [
    ["s3", ["num2", "txt2", "work-n2", "<n2>", "<c2>", "str", "int"]],
    ["s8", ["num2", "txt2", "tim", "work-n2", "<n2>", "<c2>", "str", "int"]],
    ["mixed", ["num", "txt", "dat", "tim", "<n8>"]],
    ["hexstruc", ["num", "txt", "dat", "tim", "<n8>"]],
    ["deep", ["num", "txt", "dat", "tim", "<n8>"]],
  ];

  for (const [tests, expected] of [[ok, []], [errors, [mismatch]]] as const) {
    for (const [structure, actuals] of tests) {
      for (const actual of actuals) {
        for (const kind of ["USING", "CHANGING"]) {
          it(`${expected.length === 0 ? "ok" : "error"}, ${kind} ${actual}, STRUCTURE ${structure}`, () => {
            expect(run(`
PERFORM foo ${kind} ${actual}.
FORM foo ${kind} p STRUCTURE ${structure}.
ENDFORM.`)).to.deep.equal(expected);
          });
        }
      }
    }
  }

  it("ok, literal and constant of type n", () => {
    expect(run(`
CONSTANTS const TYPE n8 VALUE '12345678'.
PERFORM foo USING '12345678'.
PERFORM foo USING const.
FORM foo USING p STRUCTURE s8.
ENDFORM.`)).to.deep.equal([]);
  });

  for (const type of ["c", "n", "x", "p", "csequence"]) {
    it("ok, generic parameter passed on, TYPE " + type, () => {
      expect(run(`
FORM bar USING q TYPE ${type}.
  PERFORM foo USING q.
  PERFORM foo CHANGING q.
ENDFORM.
FORM foo USING p STRUCTURE mixed.
ENDFORM.`)).to.deep.equal([]);
    });
  }

  it("ok, local field symbol, the FORM is defined after the call", () => {
    expect(run(`
FORM bar.
  FIELD-SYMBOLS <local> TYPE c.
  ASSIGN txt TO <local>.
  PERFORM foo USING <local>.
ENDFORM.
FORM foo USING p STRUCTURE mixed.
ENDFORM.`)).to.deep.equal([]);
  });

  it("TABLES, the row is of type n", () => {
    const form = "\nFORM foo TABLES p STRUCTURE s3.\nENDFORM.";
    expect(run("PERFORM foo TABLES tabn8." + form)).to.deep.equal([]);
    expect(run("PERFORM foo TABLES tabn2." + form)).to.deep.equal([mismatch]);
  });

});
