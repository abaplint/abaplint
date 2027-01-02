import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
CONSTANTS k0 TYPE i VALUE 0.
CONSTANTS k3 TYPE i VALUE 3.
CONSTANTS km TYPE i VALUE -1.
CONSTANTS ki TYPE i VALUE IS INITIAL.
CONSTANTS kblank TYPE i VALUE ' 5'.
CONSTANTS cc TYPE c VALUE 'A'.
CONSTANTS c5 TYPE c VALUE '5'.
CONSTANTS ccut TYPE c VALUE '5A'.
CONSTANTS n5 TYPE n LENGTH 3 VALUE '005'.
CONSTANTS n0 TYPE n LENGTH 3 VALUE '000'.
CONSTANTS s5 TYPE string VALUE \`5\`.
CONSTANTS sblank TYPE string VALUE \`5 \`.
CONSTANTS x5 TYPE x LENGTH 1 VALUE '05'.
CONSTANTS xf TYPE x LENGTH 1 VALUE '1F'.
CONSTANTS p5 TYPE p LENGTH 3 VALUE 5.
CONSTANTS pd TYPE p LENGTH 3 DECIMALS 1 VALUE '5.0'.
CONSTANTS f5 TYPE f VALUE '5'.
CONSTANTS df TYPE decfloat34 VALUE '5.5'.
CONSTANTS: BEGIN OF cs, i TYPE i VALUE 2, z TYPE i VALUE 0, c TYPE c VALUE 'A', END OF cs.
INTERFACE lif.
  CONSTANTS z TYPE i VALUE 0.
  CONSTANTS a TYPE c VALUE 'A'.
  CONSTANTS g TYPE i VALUE 4.
ENDINTERFACE.
`;

function run(abap: string): string[] {
  return runProgram(declarations + abap).map(i => i.getMessage());
}

const range = (type: string, max: number) => `The length of type "${type}" must be from 1 to ${max}`;
const notNumeric = (name: string) => `LENGTH, ${name} is not a numeric constant`;

describe("syntax.ts, value of the length of a type", () => {

  const valid = [
    `DATA a TYPE c LENGTH 1.`,
    `DATA a TYPE c LENGTH +3.`,
    `DATA a TYPE c LENGTH '3'.`,
    `DATA a TYPE c LENGTH \`3\`.`,
    `DATA a TYPE c LENGTH 262143.`,
    `DATA a TYPE n LENGTH 262143.`,
    `DATA a TYPE x LENGTH 524287.`,
    `DATA a TYPE p LENGTH 16.`,
    `DATA a TYPE c LENGTH k3.`,
    `DATA a TYPE c LENGTH c5.`,
    `DATA a TYPE c LENGTH n5.`,
    `DATA a TYPE c LENGTH s5.`,
    `DATA a TYPE c LENGTH x5.`,
    `DATA a TYPE c LENGTH p5.`,
    `DATA a TYPE c LENGTH f5.`,
    `DATA a TYPE c LENGTH cs-i.`,
    `DATA a TYPE c LENGTH cs-I.`,
    `DATA a TYPE c LENGTH lif=>g.`,
    `DATA a(3) TYPE c.`,
    `DATA a(k3) TYPE c.`,
    `DATA a(3).`,
    `DATA a(4) TYPE i.`,
    `PARAMETERS a TYPE c LENGTH 3.`,
    `PARAMETERS a TYPE c LENGTH '3'.`,
    `PARAMETERS a TYPE c LENGTH '3' & '4'.`,
    `PARAMETERS a TYPE p LENGTH '1' & '6'.`,
    `DATA a TYPE c LENGTH '1' & '2'.`,
    `DATA a TYPE c LENGTH \`1\` & \`2\`.`,
    `DATA a TYPE c LENGTH '1' & '2' & '3'.`,
    `DATA a TYPE c LENGTH '+' & '5'.`,
    `DATA a TYPE c LENGTH '' & '5'.`,
    `DATA a TYPE p LENGTH '0' & '5' DECIMALS 2.`,
    `TYPES a TYPE c LENGTH \`1\` & \`2\`.`,
    `TYPES a TYPE p DECIMALS 2 LENGTH '1' & '2'.`,
    `CONSTANTS a TYPE c LENGTH '1' & '2' VALUE 'A'.`,
    `FORM f.\n  STATICS a TYPE c LENGTH '1' & '2'.\nENDFORM.`,
    // LENGTH is ignored together with LIKE
    `DATA a LIKE k3 LENGTH 0.`,
    `DATA a LIKE k3 LENGTH cc.`,
    `DATA a LIKE k3 LENGTH 'A' & 'B'.`,
  ];
  for (const abap of valid) {
    it("ok, " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const invalid: [string, string][] = [
    [`DATA a TYPE c LENGTH 0.`, range("C", 262143)],
    [`DATA a TYPE n LENGTH 0.`, range("N", 262143)],
    [`DATA a TYPE x LENGTH 0.`, range("X", 524287)],
    [`DATA a TYPE p LENGTH 0.`, range("P", 16)],
    [`DATA a TYPE c LENGTH -1.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH '0'.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH ''.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH 262144.`, range("C", 262143)],
    [`DATA a TYPE n LENGTH 262144.`, range("N", 262143)],
    [`DATA a TYPE x LENGTH 524288.`, range("X", 524287)],
    [`DATA a TYPE p LENGTH 17.`, range("P", 16)],
    [`DATA a TYPE c LENGTH k0.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH km.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH ki.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH n0.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH cs-z.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH lif=>z.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH 'A'.`, notNumeric("'A'")],
    [`DATA a TYPE c LENGTH ' 3'.`, notNumeric("' 3'")],
    [`DATA a TYPE c LENGTH '3.5'.`, notNumeric("'3.5'")],
    [`DATA a TYPE c LENGTH cc.`, notNumeric("cc")],
    [`DATA a TYPE c LENGTH ccut.`, notNumeric("ccut")],
    [`DATA a TYPE c LENGTH kblank.`, notNumeric("kblank")],
    [`DATA a TYPE c LENGTH sblank.`, notNumeric("sblank")],
    [`DATA a TYPE c LENGTH xf.`, notNumeric("xf")],
    [`DATA a TYPE c LENGTH pd.`, notNumeric("pd")],
    [`DATA a TYPE c LENGTH df.`, notNumeric("df")],
    [`DATA a TYPE c LENGTH space.`, notNumeric("space")],
    [`DATA a TYPE c LENGTH abap_true.`, notNumeric("abap_true")],
    [`DATA a TYPE c LENGTH cs.`, notNumeric("cs")],
    [`DATA a TYPE c LENGTH cs-c.`, notNumeric("cs-c")],
    [`DATA a TYPE c LENGTH lif=>a.`, notNumeric("lif=>a")],
    [`DATA a TYPE c LENGTH '0' & '0'.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH '' & ''.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH '-' & '5'.`, range("C", 262143)],
    [`DATA a TYPE c LENGTH '300' & '000'.`, range("C", 262143)],
    [`DATA a TYPE p LENGTH '1' & '7'.`, range("P", 16)],
    [`DATA a TYPE c LENGTH '1' & 'A'.`, notNumeric("'1' & 'A'")],
    [`DATA a TYPE c LENGTH '1 ' & '2'.`, notNumeric("'1 ' & '2'")],
    [`DATA a TYPE c LENGTH \`1\` & \`2 \`.`, notNumeric("`1` & `2 `")],
    [`DATA a TYPE c LENGTH '1' & '2'(001).`, notNumeric("'1' & '2'(001)")],
    [`TYPES a TYPE c LENGTH '1' & 'A'.`, notNumeric("'1' & 'A'")],
    [`CONSTANTS a TYPE c LENGTH '1' & 'A' VALUE 'A'.`, notNumeric("'1' & 'A'")],
    [`DATA a TYPE i LENGTH '1' & '2'.`, `"LENGTH" can only be specified for types C, N, X, or P`],
    [`DATA a(0) TYPE c.`, range("C", 262143)],
    [`DATA a(k0) TYPE c.`, range("C", 262143)],
    [`DATA a(cc) TYPE c.`, notNumeric("cc")],
    [`DATA a(17) TYPE p.`, range("P", 16)],
    [`DATA a(0) TYPE i.`, range("I", 524287)],
    [`DATA a(0).`, range("C", 262143)],
    [`DATA a(k0).`, range("C", 262143)],
    [`DATA a(cc).`, notNumeric("cc")],
    [`DATA a(0) TYPE c OCCURS 0.`, range("C", 262143)],
    [`TYPES a TYPE c LENGTH 0.`, range("C", 262143)],
    [`TYPES a TYPE c LENGTH cs.`, notNumeric("cs")],
    [`TYPES a(cc) TYPE c.`, notNumeric("cc")],
    [`TYPES: BEGIN OF a, b TYPE c LENGTH cc, END OF a.`, notNumeric("cc")],
    [`DATA: BEGIN OF a, b TYPE c LENGTH 0, END OF a.`, range("C", 262143)],
    [`CONSTANTS a TYPE c LENGTH 0 VALUE 'A'.`, range("C", 262143)],
    [`CONSTANTS a(k0) TYPE c VALUE 'A'.`, range("C", 262143)],
    [`FORM f.\n  STATICS a TYPE c LENGTH 0.\nENDFORM.`, range("C", 262143)],
    [`FORM f.\n  STATICS a TYPE c LENGTH cs.\nENDFORM.`, notNumeric("cs")],
    [`CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    CONSTANTS k TYPE i VALUE 0.
    DATA a TYPE c LENGTH lcl=>k.\nENDCLASS.\nCLASS lcl IMPLEMENTATION.\nENDCLASS.`, range("C", 262143)],
    [`PARAMETERS a TYPE c LENGTH 0.`, range("C", 262143)],
    [`PARAMETERS a TYPE c LENGTH 'A'.`, notNumeric("'A'")],
    [`PARAMETERS a TYPE p LENGTH 17.`, range("P", 16)],
    [`PARAMETERS a TYPE p LENGTH '1' & '7'.`, range("P", 16)],
    [`PARAMETERS a TYPE c LENGTH '1' & 'A'.`, notNumeric("'1' & 'A'")],
    [`PARAMETERS a LENGTH 0.`, range("C", 262143)],
    [`PARAMETERS a(0) TYPE c.`, range("C", 262143)],
    [`PARAMETERS a(cc) TYPE c.`, notNumeric("cc")],
  ];
  for (const [abap, message] of invalid) {
    it("error, " + abap, () => {
      expect(run(abap)).to.deep.equal([message]);
    });
  }

  it("the declared field exists, no follow-up error", () => {
    expect(run(`DATA a TYPE c LENGTH 0.\na = 'A'.\nWRITE a.`)).to.deep.equal([range("C", 262143)]);
  });

  it("a constant in brackets without TYPE gives the length", () => {
    expect(run(`DATA a(k3).\nWRITE a+2(1).`)).to.deep.equal([]);
    expect(run(`DATA a(k3).\nWRITE a+3(1).`).length).to.equal(1);
  });

  for (const declaration of [
    `DATA a TYPE c LENGTH '1' & '2'.`,
    `DATA a TYPE c LENGTH \`1\` & \`2\`.`,
    `TYPES ty TYPE c LENGTH '1' & '2'.\nDATA a TYPE ty.`,
    `CONSTANTS a TYPE c LENGTH '1' & '2' VALUE 'A'.`,
    `PARAMETERS a TYPE c LENGTH '1' & '2'.\nSTART-OF-SELECTION.`,
  ]) {
    it("literals joined by &, the length is 12, " + declaration, () => {
      expect(run(`${declaration}\nWRITE a+11(1).`)).to.deep.equal([]);
      expect(run(`${declaration}\nWRITE a+12(1).`).length).to.equal(1);
    });
  }

  it("a constant of an unknown class, the value is not known", () => {
    expect(runProgram(`DATA a TYPE c LENGTH zcl_void=>foo.`, [], undefined, "FOO")).to.deep.equal([]);
  });

});
