import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Release} from "../../../src/version";

describe("syntax.ts, built-in function as a CASE operand before 7.40 SP02", () => {

  it("error, to_lower( ) with a mixed case name", () => {
    const issues = runProgram(`DATA foo TYPE string.
CASE To_Lower( foo ).
  WHEN OTHERS.
ENDCASE.`, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal(
      ["Built-in function To_Lower not allowed as CASE/WHEN operand before v740sp02"]);
  });

  it("ok, a static method of the same name hides the built-in function", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS to_lower IMPORTING val TYPE string RETURNING VALUE(r) TYPE string.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD to_lower.
    r = val.
  ENDMETHOD.
  METHOD run.
    DATA foo TYPE string.
    CASE to_lower( foo ).
      WHEN OTHERS.
    ENDCASE.
  ENDMETHOD.
ENDCLASS.`, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

});
