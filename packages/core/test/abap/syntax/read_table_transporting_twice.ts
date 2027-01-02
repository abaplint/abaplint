import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA w TYPE ty_row.
`;

function runReport(statement: string): string[] {
  return runProgram(definitions + statement).map(i => i.getMessage());
}

function runMethod(statement: string): string[] {
  return runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${definitions}
    ${statement}
  ENDMETHOD.
ENDCLASS.`).map(i => i.getMessage());
}

describe("syntax, READ TABLE with TRANSPORTING twice", () => {

  const invalid = [
    "READ TABLE t TRANSPORTING NO FIELDS INDEX 1 TRANSPORTING n.",
    "READ TABLE t TRANSPORTING NO FIELDS INDEX 1 TRANSPORTING NO FIELDS.",
    "READ TABLE t TRANSPORTING NO FIELDS INDEX 1 TRANSPORTING ALL FIELDS.",
    "READ TABLE t TRANSPORTING NO FIELDS TRANSPORTING NO FIELDS INDEX 1.",
    "READ TABLE t INDEX 1 TRANSPORTING ALL FIELDS TRANSPORTING NO FIELDS.",
    "READ TABLE t TRANSPORTING NO FIELDS WITH KEY n = 1 TRANSPORTING n.",
    "READ TABLE t TRANSPORTING NO FIELDS WITH KEY n = 1 BINARY SEARCH TRANSPORTING NO FIELDS.",
    "READ TABLE t FROM w TRANSPORTING NO FIELDS TRANSPORTING NO FIELDS.",
  ];
  const message = "READ TABLE, TRANSPORTING can only be specified once";
  for (const statement of invalid) {
    it("error: " + statement, () => {
      expect(runMethod(statement)).to.deep.equal([message]);
      expect(runReport(statement)).to.deep.equal([message]);
    });
  }

  const valid = [
    "READ TABLE t TRANSPORTING NO FIELDS INDEX 1.",
    "READ TABLE t INDEX 1 TRANSPORTING NO FIELDS.",
    "READ TABLE t TRANSPORTING NO FIELDS WITH KEY n = 1 BINARY SEARCH.",
    "READ TABLE t FROM w TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO w INDEX 1 TRANSPORTING n.",
    "READ TABLE t INTO w INDEX 1 COMPARING n TRANSPORTING NO FIELDS.",
  ];
  for (const statement of valid) {
    it("no issue: " + statement, () => {
      expect(runMethod(statement)).to.deep.equal([]);
      expect(runReport(statement)).to.deep.equal([]);
    });
  }

});
