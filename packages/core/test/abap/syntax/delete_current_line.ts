import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE c LENGTH 5,
       END OF ty.
TYPES tt TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
DATA st TYPE tt.
DATA so TYPE SORTED TABLE OF ty WITH UNIQUE KEY a.
DATA ha TYPE HASHED TABLE OF ty WITH UNIQUE KEY a.
DATA hl TYPE STANDARD TABLE OF ty WITH HEADER LINE.
DATA ref TYPE REF TO tt.
DATA: BEGIN OF s,
        t TYPE tt,
      END OF s.
DATA wa TYPE ty.
FIELD-SYMBOLS <std> TYPE STANDARD TABLE.
FIELD-SYMBOLS <idx> TYPE INDEX TABLE.
FIELD-SYMBOLS <srt> TYPE SORTED TABLE.
FIELD-SYMBOLS <hsh> TYPE HASHED TABLE.
FIELD-SYMBOLS <gen> TYPE tt.
`;

function run(abap: string): string[] {
  return runProgram(definitions + abap).map(i => i.getMessage());
}

describe("syntax, DELETE itab, the current line of a LOOP", () => {

  const ok = [
    "DELETE st.",
    "DELETE so.",
    "DELETE hl.",
    "DELETE st[].",
    "DELETE hl[].",
    "DELETE s-t.",
    "DELETE ref->*.",
    "DELETE <std>.",
    "DELETE <idx>.",
    "DELETE <srt>.",
    "DELETE <gen>.",
    "LOOP AT st INTO wa.\n  DELETE st.\nENDLOOP.",
    "LOOP AT st INTO wa.\nENDLOOP.\nDELETE st.",
    "LOOP AT so INTO wa.\n  DELETE st.\nENDLOOP.",
    "DO 2 TIMES.\n  DELETE st.\nENDDO.",
    "DELETE TABLE hl.",
  ];
  for (const statement of ok) {
    it("ok, " + statement.replace(/\n\s*/g, " "), () => {
      expect(run(statement)).to.deep.equal([]);
    });
  }

  const hashed = [
    "DELETE ha.",
    "DELETE ha[].",
    "DELETE <hsh>.",
    "LOOP AT ha INTO wa.\n  DELETE ha.\nENDLOOP.",
    "LOOP AT so INTO wa.\n  DELETE ha.\nENDLOOP.",
  ];
  for (const statement of hashed) {
    it("error, hashed table, " + statement.replace(/\n\s*/g, " "), () => {
      expect(run(statement)).to.deep.equal(["Implicit or explicit index operation on hashed table is not possible"]);
    });
  }

  for (const statement of ["DELETE TABLE st.", "DELETE TABLE so.", "DELETE TABLE ha.", "DELETE TABLE hl[]."]) {
    it("error, no header line, " + statement, () => {
      expect(run(statement)).to.deep.equal(["Table does not have header line"]);
    });
  }

  it("ok, in a subroutine called from the LOOP", () => {
    expect(run(`
START-OF-SELECTION.
  LOOP AT st INTO wa.
    PERFORM remove.
  ENDLOOP.

FORM remove.
  DELETE st.
ENDFORM.`)).to.deep.equal([]);
  });

  it("ok, in a method called from the LOOP", () => {
    expect(run(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
  PRIVATE SECTION.
    DATA rows TYPE tt.
    METHODS remove.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    LOOP AT rows INTO DATA(row).
      remove( ).
    ENDLOOP.
  ENDMETHOD.
  METHOD remove.
    DELETE rows.
  ENDMETHOD.
ENDCLASS.`)).to.deep.equal([]);
  });

  it("ok, TABLES parameter", () => {
    expect(run(`
FORM remove TABLES tab LIKE st.
  DELETE tab.
  DELETE tab[].
  DELETE TABLE tab.
ENDFORM.`)).to.deep.equal([]);
  });

});
