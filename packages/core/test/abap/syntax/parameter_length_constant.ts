import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
CONSTANTS k0 TYPE i VALUE 0.
CONSTANTS k3 TYPE i VALUE 3.
CONSTANTS k17 TYPE i VALUE 17.
CONSTANTS cc TYPE c VALUE 'A'.
CONSTANTS c5 TYPE c VALUE '5'.
CONSTANTS: BEGIN OF cs, i TYPE i VALUE 2, END OF cs.
DATA v TYPE i.
DATA: BEGIN OF vs, i TYPE i, END OF vs.
INTERFACE lif.
  CONSTANTS g TYPE i VALUE 4.
ENDINTERFACE.
`;

function run(abap: string): string[] {
  return runProgram(declarations + abap).map(i => i.getMessage());
}

describe("syntax.ts, PARAMETERS, LENGTH with a constant", () => {

  const valid = [
    `PARAMETERS a TYPE c LENGTH k3.`,
    `PARAMETERS a TYPE c LENGTH cs-i.`,
    `PARAMETERS a TYPE c LENGTH lif=>g.`,
    `PARAMETERS a TYPE c LENGTH c5.`,
    `PARAMETERS a TYPE n LENGTH k3.`,
    `PARAMETERS a TYPE x LENGTH k3.`,
    `PARAMETERS a TYPE p LENGTH k3 DECIMALS 2.`,
    `PARAMETERS a TYPE p DECIMALS 2 LENGTH k3.`,
    `PARAMETERS a LENGTH k3.`,
    `PARAMETERS a LENGTH k3 TYPE c.`,
    `PARAMETERS a DEFAULT 'A' LENGTH k3.`,
    `PARAMETERS a TYPE c LENGTH k3 DEFAULT 'A' OBLIGATORY LOWER CASE.`,
    `PARAMETERS a TYPE c OBLIGATORY LENGTH cs-i MODIF ID abc.`,
    `PARAMETERS a TYPE c LENGTH k3 AS LISTBOX VISIBLE LENGTH 10.`,
    `PARAMETERS a LIKE k3 LENGTH k3.`,
  ];
  for (const abap of valid) {
    it("ok, " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const invalid: [string, string][] = [
    [`PARAMETERS a TYPE c LENGTH k0.`, `The length of type "C" must be from 1 to 262143`],
    [`PARAMETERS a TYPE p LENGTH k17.`, `The length of type "P" must be from 1 to 16`],
    [`PARAMETERS a TYPE c LENGTH cc.`, `LENGTH, cc is not a numeric constant`],
    [`PARAMETERS a TYPE c LENGTH cs.`, `LENGTH, cs is not a numeric constant`],
    [`PARAMETERS a TYPE c LENGTH v.`, `VALUE, v is not a constant`],
    [`PARAMETERS a TYPE c LENGTH vs-i.`, `VALUE, vs-i is not a constant`],
    [`PARAMETERS a TYPE c LENGTH nope.`, `"nope" not found, findTop`],
    [`PARAMETERS a TYPE c LENGTH k3 USER-COMMAND u.`, `USER-COMMAND and LENGTH not possible together`],
    [`PARAMETERS a TYPE c LENGTH k3 RADIOBUTTON GROUP g.`, `RADIOBUTTON and LENGTH not possible together`],
  ];
  for (const [abap, message] of invalid) {
    it("error, " + abap, () => {
      expect(run(abap)).to.deep.equal([message]);
    });
  }

  it("the parameter has the length of the constant", () => {
    const abap = `
PARAMETERS a TYPE c LENGTH k3.
START-OF-SELECTION.
  WRITE a+2(1).
  WRITE a+3(1).`;
    expect(run(abap).length).to.equal(1);
  });

});
