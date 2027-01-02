import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY kn COMPONENTS n.
DATA w TYPE ty_row.
`;

const message = "READ TABLE, TRANSPORTING NO FIELDS cannot be used with INTO, except with COMPARING";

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

describe("syntax, READ TABLE INTO with TRANSPORTING NO FIELDS", () => {

  const invalid = [
    "READ TABLE t INTO w INDEX 1 TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO DATA(x) INDEX 1 TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO w WITH KEY n = 1 BINARY SEARCH TRANSPORTING NO FIELDS.",
    "READ TABLE t FROM w INTO w TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO w INDEX 1 COMPARING NO FIELDS TRANSPORTING NO FIELDS.",
  ];

  for (const statement of invalid) {
    it("method, error: " + statement, () => {
      expect(runMethod(statement)).to.deep.equal([message]);
    });

    it("report, tolerated: " + statement, () => {
      expect(runReport(statement)).to.deep.equal([]);
    });
  }

  const valid = [
    "READ TABLE t INDEX 1 TRANSPORTING NO FIELDS.",
    "READ TABLE t TRANSPORTING NO FIELDS WITH KEY kn COMPONENTS n = 1.",
    "READ TABLE t FROM w USING KEY kn TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO w INDEX 1 TRANSPORTING ALL FIELDS.",
    "READ TABLE t INTO w INDEX 1 TRANSPORTING n.",
    "READ TABLE t INTO w INDEX 1 COMPARING NO FIELDS TRANSPORTING ALL FIELDS.",
    "READ TABLE t INTO w INDEX 1 COMPARING n TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO w INDEX 1 TRANSPORTING NO FIELDS COMPARING n.",
    "READ TABLE t INTO w INDEX 1 COMPARING ALL FIELDS TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO w INDEX 1 COMPARING ('N') TRANSPORTING NO FIELDS.",
    "READ TABLE t INTO DATA(x) INDEX 1 COMPARING n TRANSPORTING NO FIELDS.",
  ];

  for (const statement of valid) {
    it("method, no issue: " + statement, () => {
      expect(runMethod(statement)).to.deep.equal([]);
    });
  }

});
