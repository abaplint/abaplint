import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
CONSTANTS k0 TYPE i VALUE 0.
CONSTANTS k3 TYPE i VALUE 3.
CONSTANTS k16 TYPE i VALUE 16.
CONSTANTS km TYPE i VALUE -1.
CONSTANTS kk TYPE i VALUE k3.
CONSTANTS cc TYPE c VALUE 'A'.
CONSTANTS c5 TYPE c VALUE '5'.
CONSTANTS s5 TYPE string VALUE '5'.
CONSTANTS n4 TYPE n LENGTH 2 VALUE '04'.
CONSTANTS p2 TYPE p LENGTH 3 DECIMALS 1 VALUE '2.0'.
CONSTANTS x3 TYPE x VALUE '03'.
CONSTANTS: BEGIN OF cs, i TYPE i VALUE 2, END OF cs.
DATA v TYPE i VALUE 4.
DATA: BEGIN OF vs, i TYPE i, END OF vs.
DATA dref TYPE REF TO i.
FIELD-SYMBOLS <fs> TYPE i.
INTERFACE lif.
  CONSTANTS g TYPE i VALUE 4.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS g TYPE i VALUE 4.
    CLASS-DATA d TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
`;

/** the issues of the parameter, and of a reference to a packed number with the decimals */
function run(parameter: string, length: number, decimals: number): string[] {
  return runProgram(declarations + `
PARAMETERS a ${parameter}.
TYPES ty TYPE p LENGTH ${length} DECIMALS ${decimals}.
DATA ref TYPE REF TO ty.
START-OF-SELECTION.
  GET REFERENCE OF a INTO ref.`).map(i => i.getMessage());
}

describe("syntax.ts, PARAMETERS, DECIMALS with a constant or a literal", () => {

  const tests: [string, number][] = [
    ["3", 3],
    ["03", 3],
    ["'3'", 3],
    ["`3`", 3],
    ["'0' & '3'", 3],
    ["k3", 3],
    ["kk", 3],
    ["c5", 5],
    ["s5", 5],
    ["n4", 4],
    ["cs-i", 2],
    ["lif=>g", 4],
    ["lcl=>g", 4],
    // no more than 14
    ["14", 14],
    ["15", 14],
    ["'16'", 14],
    ["k16", 14],
    // anything else stands for 0
    ["0", 0],
    ["k0", 0],
    ["-3", 0],
    ["km", 0],
    ["''", 0],
    ["' 3'", 0],
    ["'A'", 0],
    ["'3'(001)", 0],
    ["TEXT-001", 0],
    ["cc", 0],
    ["p2", 0],
    ["c5(1)", 0],
    ["c5+0(1)", 0],
    ["v", 0],
    ["vs-i", 0],
    ["dref->*", 0],
    ["<fs>", 0],
    ["lcl=>d", 0],
    ["nope", 0],
    ["space", 0],
    ["sy-tabix", 0],
  ];
  for (const [operand, decimals] of tests) {
    it(`DECIMALS ${operand}, has ${decimals}`, () => {
      const parameter = `TYPE p LENGTH 8 DECIMALS ${operand}`;
      expect(run(parameter, 8, decimals)).to.deep.equal([]);
      expect(run(parameter, 8, decimals + 1).length).to.equal(1);
    });
  }

  it("the order of the additions does not matter", () => {
    expect(run("DECIMALS k3 TYPE p", 8, 3)).to.deep.equal([]);
    expect(run("DEFAULT 1 DECIMALS k3 OBLIGATORY LENGTH k3 TYPE p", 3, 3)).to.deep.equal([]);
    expect(run("TYPE p DECIMALS '3' DEFAULT '1.234' MODIF ID abc", 8, 3)).to.deep.equal([]);
  });

  it("the value is not known, no issues", () => {
    expect(run("TYPE p DECIMALS x3", 8, 3)).to.deep.equal([]);
    expect(run("TYPE p DECIMALS cl_void=>g", 8, 3)).to.deep.equal([]);
  });

});
