import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, OVERLAY", () => {
  const program = (statement: string): string => `
DATA c8 TYPE c LENGTH 8.
DATA s TYPE string.
DATA i TYPE i.
DATA x4 TYPE x LENGTH 4.
CONSTANTS co TYPE c LENGTH 8 VALUE 'abc'.
${statement}`;

  const messages = (statement: string): string[] => {
    return runProgram(program(statement)).map(i => i.getMessage());
  };

  for (const statement of ["OVERLAY zzz WITH s.", "OVERLAY c8 WITH zzz.", "OVERLAY c8 WITH s ONLY zzz.",
    "OVERLAY co WITH s.", "OVERLAY x4 WITH s.", "OVERLAY c8 WITH x4."]) {
    it("error, " + statement, () => {
      expect(messages(statement).length).to.equal(1);
    });
  }

  for (const statement of ["OVERLAY c8 WITH s.", "OVERLAY c8 WITH co ONLY s.", "OVERLAY s WITH c8+1(2).",
    "OVERLAY c8+2(3) WITH 'xyz' ONLY ` `.", "OVERLAY s WITH |{ i }|."]) {
    it("ok, " + statement, () => {
      expect(messages(statement)).to.deep.equal([]);
    });
  }
});
