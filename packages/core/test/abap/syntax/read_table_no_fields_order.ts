import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const data = `
  TYPES: BEGIN OF ty_row,
           k TYPE c LENGTH 1,
           n TYPE i,
         END OF ty_row.
  DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
  DATA w TYPE ty_row.
  DATA r TYPE REF TO ty_row.
  FIELD-SYMBOLS <f> TYPE ty_row.`;

function messages(statement: string): string[] {
  return runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.${data}
    ${statement}
  ENDMETHOD.
ENDCLASS.`).map(i => i.getMessage());
}

describe("Syntax - READ TABLE, TRANSPORTING NO FIELDS in front of the target", () => {

  const valid = [
    "READ TABLE t COMPARING k n TRANSPORTING NO FIELDS WITH KEY n = 1 INTO w.",
    "READ TABLE t WITH KEY n = 1 COMPARING k n TRANSPORTING NO FIELDS INTO w.",
    "READ TABLE t COMPARING n TRANSPORTING NO FIELDS WITH KEY n = 1 BINARY SEARCH INTO w.",
    "READ TABLE t COMPARING n TRANSPORTING NO FIELDS INDEX 1 INTO w.",
    "READ TABLE t TRANSPORTING NO FIELDS INDEX 1 INTO w COMPARING n.",
    "READ TABLE t COMPARING ALL FIELDS TRANSPORTING NO FIELDS INDEX 1 INTO w.",
    "READ TABLE t COMPARING ('N') TRANSPORTING NO FIELDS INDEX 1 INTO w.",
    "READ TABLE t FROM w COMPARING n TRANSPORTING NO FIELDS INTO w.",
    "READ TABLE t INDEX 1 COMPARING n TRANSPORTING NO FIELDS INTO DATA(x).\n    x-n = 2.",
    // without another target
    "READ TABLE t TRANSPORTING NO FIELDS INDEX 1.",
    "READ TABLE t INDEX 1 TRANSPORTING NO FIELDS.",
  ];
  for (const statement of valid) {
    it(statement, () => {
      expect(messages(statement)).to.deep.equal([]);
    });
  }

  const invalid = [
    {statement: "READ TABLE t TRANSPORTING NO FIELDS INDEX 1 ASSIGNING <f>.", addition: "ASSIGNING"},
    {statement: "READ TABLE t COMPARING n TRANSPORTING NO FIELDS INDEX 1 ASSIGNING <f>.", addition: "ASSIGNING"},
    {statement: "READ TABLE t INDEX 1 ASSIGNING <f> TRANSPORTING NO FIELDS.", addition: "ASSIGNING"},
    {statement: "READ TABLE t TRANSPORTING NO FIELDS INDEX 1 REFERENCE INTO r.", addition: "REFERENCE INTO"},
    {statement: "READ TABLE t REFERENCE INTO r INDEX 1 TRANSPORTING NO FIELDS.", addition: "REFERENCE INTO"},
  ];
  for (const {statement, addition} of invalid) {
    it(statement, () => {
      expect(messages(statement)).to.deep.equal([`READ TABLE, TRANSPORTING NO FIELDS cannot be used with ${addition}`]);
    });
  }

});
