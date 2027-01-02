import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ENUM en, e0, e1, END OF ENUM en.
CONSTANTS k0 TYPE i VALUE 0.
CONSTANTS k3 TYPE i VALUE 3.
CONSTANTS km TYPE i VALUE -1.
CONSTANTS ki TYPE i VALUE IS INITIAL.
CONSTANTS cc TYPE c VALUE 'A'.
CONSTANTS c3 TYPE c VALUE '3'.
CONSTANTS n3 TYPE n LENGTH 3 VALUE '003'.
CONSTANTS s3 TYPE string VALUE \`3\`.
CONSTANTS sblank TYPE string VALUE \`3 \`.
CONSTANTS x3 TYPE x LENGTH 1 VALUE '03'.
CONSTANTS xf TYPE x LENGTH 1 VALUE '0F'.
CONSTANTS p3 TYPE p LENGTH 3 VALUE 3.
CONSTANTS pd TYPE p LENGTH 3 DECIMALS 1 VALUE '3.0'.
CONSTANTS f3 TYPE f VALUE '3'.
CONSTANTS df TYPE decfloat34 VALUE '3'.
CONSTANTS: BEGIN OF cs, i TYPE i VALUE 3, c TYPE c VALUE 'A', END OF cs.
INTERFACE lif.
  CONSTANTS g TYPE i VALUE 3.
  CONSTANTS a TYPE c VALUE 'A'.
ENDINTERFACE.
DATA v TYPE i VALUE 3.
DATA: BEGIN OF vs, i TYPE i, END OF vs.
TYPES t0 TYPE p LENGTH 8 DECIMALS 0.
TYPES t3 TYPE p LENGTH 8 DECIMALS 3.
TYPES t12 TYPE p LENGTH 8 DECIMALS 12.
DATA r0 TYPE REF TO t0.
DATA r3 TYPE REF TO t3.
DATA r12 TYPE REF TO t12.
`;

function run(abap: string): string[] {
  return runProgram(declarations + abap).map(i => i.getMessage());
}

const notNumeric = (name: string) => `DECIMALS, ${name} is not an unsigned numeric constant`;

describe("syntax.ts, DECIMALS with a constant or a literal", () => {

  const valid: [string, number][] = [
    ["3", 3],
    ["03", 3],
    ["'3'", 3],
    ["`3`", 3],
    ["'03'", 3],
    ["'1' & '2'", 12],
    ["`1` & `2`", 12],
    ["''", 0],
    ["k0", 0],
    ["ki", 0],
    ["k3", 3],
    ["c3", 3],
    ["n3", 3],
    ["s3", 3],
    ["x3", 3],
    ["p3", 3],
    ["f3", 3],
    ["df", 3],
    ["cs-i", 3],
    ["cs-I", 3],
    ["lif=>g", 3],
  ];
  for (const [operand, decimals] of valid) {
    it(`DECIMALS ${operand}, has ${decimals}`, () => {
      // the reference only takes a field with the same number of decimals
      const abap = (ref: string) => `DATA a TYPE p LENGTH 8 DECIMALS ${operand}.\nGET REFERENCE OF a INTO ${ref}.`;
      expect(run(abap("r" + decimals))).to.deep.equal([]);
      expect(run(abap(decimals === 3 ? "r0" : "r3")).length).to.equal(1);
    });
  }

  const declared: [string, string][] = [
    ["DATA a DECIMALS k3 TYPE p LENGTH 8.", "a"],
    ["DATA a LENGTH 8 DECIMALS cs-i VALUE 1 TYPE p.", "a"],
    ["DATA a(8) TYPE p DECIMALS k3.", "a"],
    ["TYPES ty TYPE p LENGTH 8 DECIMALS k3.\nDATA a TYPE ty.", "a"],
    ["TYPES: BEGIN OF ty, a TYPE p LENGTH 8 DECIMALS '3', END OF ty.\nDATA s TYPE ty.", "s-a"],
    ["DATA: BEGIN OF s, a TYPE p LENGTH 8 DECIMALS k3, END OF s.", "s-a"],
    ["CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    CONSTANTS k TYPE i VALUE 3.\n    CLASS-DATA a TYPE p LENGTH 8 DECIMALS k." +
      "\n    CLASS-DATA b TYPE p LENGTH 8 DECIMALS lcl=>k.\nENDCLASS.\nCLASS lcl IMPLEMENTATION.\nENDCLASS.", "lcl=>b"],
  ];
  for (const [abap, name] of declared) {
    it("ok, " + abap, () => {
      expect(run(`${abap}\nGET REFERENCE OF ${name} INTO r3.`)).to.deep.equal([]);
      expect(run(`${abap}\nGET REFERENCE OF ${name} INTO r0.`).length).to.equal(1);
    });
  }

  it("ok, CONSTANTS and STATICS", () => {
    expect(run(`CONSTANTS a TYPE p LENGTH 8 DECIMALS k3 VALUE '1.234'.`)).to.deep.equal([]);
    expect(run(`FORM f.
  STATICS a TYPE p LENGTH 8 DECIMALS k3.
  GET REFERENCE OF a INTO r3.
ENDFORM.`)).to.deep.equal([]);
  });

  const invalid: [string, string][] = [
    ["-1", notNumeric("-1")],
    ["+3", notNumeric("+3")],
    ["'-1'", notNumeric("'-1'")],
    ["'+3'", notNumeric("'+3'")],
    ["'A'", notNumeric("'A'")],
    ["' 3'", notNumeric("' 3'")],
    ["'3.0'", notNumeric("'3.0'")],
    ["km", notNumeric("km")],
    ["cc", notNumeric("cc")],
    ["sblank", notNumeric("sblank")],
    ["xf", notNumeric("xf")],
    ["pd", notNumeric("pd")],
    ["cs", notNumeric("cs")],
    ["cs-c", notNumeric("cs-c")],
    ["lif=>a", notNumeric("lif=>a")],
    ["space", notNumeric("space")],
    ["abap_true", notNumeric("abap_true")],
    ["v", "VALUE, v is not a constant"],
    ["vs-i", "VALUE, vs-i is not a constant"],
    ["sy-tabix", "VALUE, sy-tabix is not a constant"],
    ["foo", `"foo" not found, findTop`],
    ["lif=>foo", `Attribute or constant "foo" not found in "lif"`],
  ];
  for (const [operand, message] of invalid) {
    it(`error, DECIMALS ${operand}`, () => {
      expect(run(`DATA a TYPE p LENGTH 8 DECIMALS ${operand}.`)).to.deep.equal([message]);
      expect(run(`TYPES a TYPE p LENGTH 8 DECIMALS ${operand}.`)).to.deep.equal([message]);
      expect(run(`CONSTANTS a TYPE p LENGTH 8 DECIMALS ${operand} VALUE 1.`)).to.deep.equal([message]);
      expect(run(`FORM f.\n  STATICS a TYPE p LENGTH 8 DECIMALS ${operand}.\nENDFORM.`)).to.deep.equal([message]);
    });
  }

  it("error, a constant behind DECIMALS and another type than p", () => {
    const message = `"DECIMALS" can be specified only for type P`;
    expect(run(`DATA a TYPE i DECIMALS k3.`)).to.deep.equal([message]);
    expect(run(`DATA a TYPE t3 DECIMALS k3.`)).to.deep.equal([message]);
    expect(run(`DATA a DECIMALS k3.`)).to.deep.equal([message]);
  });

  it("the declared field exists, no follow-up error", () => {
    expect(run(`DATA a TYPE p LENGTH 8 DECIMALS cc.\na = '1.5'.\nWRITE a.`)).to.deep.equal([notNumeric("cc")]);
  });

  it("the value is not known, a constant of an unknown class and an enumerated constant", () => {
    expect(runProgram(`DATA a TYPE p LENGTH 8 DECIMALS zcl_void=>foo.
TYPES t3 TYPE p LENGTH 8 DECIMALS 3.
DATA r3 TYPE REF TO t3.
GET REFERENCE OF a INTO r3.`, [], undefined, "FOO")).to.deep.equal([]);
    expect(run(`DATA a TYPE p LENGTH 8 DECIMALS e1.\nGET REFERENCE OF a INTO r3.`)).to.deep.equal([]);
  });

});
