import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, inline table body", () => {
  it("does not inherit a header line", () => {
    const issues = runProgram(`REPORT zrep_f.
TYPES ty_r TYPE RANGE OF c.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING ir TYPE ty_r.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA gv TYPE c.
SELECT-OPTIONS s_bukrs FOR gv.
FORM f.
  DATA(r_bukrs) = s_bukrs[].
  lcl=>m( r_bukrs ).
ENDFORM.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});
