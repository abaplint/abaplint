import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, GET REFERENCE OF a table expression", () => {
  const program = (statement: string): string => `
TYPES: BEGIN OF r,
         k TYPE c LENGTH 3,
         n TYPE i,
       END OF r.
TYPES tt TYPE STANDARD TABLE OF r WITH EMPTY KEY.
DATA t2 TYPE tt.
DATA refs TYPE STANDARD TABLE OF REF TO r WITH EMPTY KEY.
DATA tref TYPE REF TO tt.
DATA row TYPE r.
DATA dr TYPE REF TO r.
FIELD-SYMBOLS <row> TYPE r.
FIELD-SYMBOLS <tab> TYPE tt.
${statement}`;

  const errors = [
    "GET REFERENCE OF t2[ 1 ] INTO DATA(r1).",
    "GET REFERENCE OF t2[ 1 ] INTO dr.",
    "GET REFERENCE OF t2[ k = 'A' ] INTO dr.",
    "GET REFERENCE OF t2[ 1 ]-k INTO DATA(r1).",
    "GET REFERENCE OF t2[ 1 ]-k+1(1) INTO DATA(r1).",
    "GET REFERENCE OF refs[ 1 ]->* INTO DATA(r1).",
    "GET REFERENCE OF refs[ 1 ]->n INTO DATA(r1).",
    "GET REFERENCE OF tref->*[ 1 ] INTO dr.",
    "GET REFERENCE OF <tab>[ 1 ] INTO dr.",
  ];
  for (const abap of errors) {
    it("error, " + abap, () => {
      const issues = runProgram(program(abap));
      expect(issues.map(i => i.getMessage())).to.deep.equal(["GET REFERENCE OF, table expression not allowed as the data object"]);
    });
  }

  const ok = [
    "GET REFERENCE OF t2 INTO DATA(r1).",
    "GET REFERENCE OF t2[] INTO DATA(r1).",
    "GET REFERENCE OF row INTO dr.",
    "GET REFERENCE OF row-k+1(1) INTO DATA(r1).",
    "GET REFERENCE OF dr->n INTO DATA(r1).",
    "GET REFERENCE OF dr->* INTO DATA(r1).",
    "GET REFERENCE OF tref->* INTO DATA(r1).",
    "GET REFERENCE OF <row> INTO dr.",
    "dr = REF #( t2[ 1 ] ).",
    "DATA(r1) = REF #( t2[ 1 ]-k ).",
  ];
  for (const abap of ok) {
    it("ok, " + abap, () => {
      const issues = runProgram(program(abap));
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }
});
