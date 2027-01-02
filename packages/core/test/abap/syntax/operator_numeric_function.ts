import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Release} from "../../../src/version";

const program = (condition: string, parameterType: string): string => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_hex RETURNING VALUE(r) TYPE xstring.
    CLASS-METHODS run IMPORTING par TYPE ${parameterType}.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_hex.
  ENDMETHOD.
  METHOD run.
    DATA i TYPE i.
    DATA c TYPE c LENGTH 4.
    DATA s TYPE string.
    DATA x TYPE x LENGTH 4.
    DATA xtab TYPE STANDARD TABLE OF xstring WITH EMPTY KEY.
    IF ${condition}.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;

const messages = (condition: string, parameterType = "simple"): string[] =>
  runProgram(program(condition, parameterType), [], Release.v758).map(i => i.getMessage());

describe("syntax.ts, numeric function after CS and the byte operators", () => {
  const ok = [
    "c CS strlen( s )",
    "'abc' CS strlen( c )",
    "c CS xstrlen( x )",
    "lcl=>get_hex( ) O xstrlen( x )",
    "lcl=>get_hex( ) Z xstrlen( x )",
    "lcl=>get_hex( ) M strlen( s )",
    "lcl=>get_hex( ) BYTE-CO xstrlen( x )",
    "xtab[ 1 ] O xstrlen( x )",
    "x O xstrlen( x )",
    "par CS 'a'",
    "'a' CS par",
  ];
  for (const condition of ok) {
    it("ok, " + condition, () => {
      expect(messages(condition)).to.deep.equal([]);
    });
  }

  const csErrors = [
    "i CS 'a'",
    "c CS i",
    "c CS strlen( s && s )",
    "s && s CS strlen( s )",
    "( s && s ) CS strlen( s )",
    "|a{ i }| CS strlen( s )",
    "to_upper( s ) CS strlen( s )",
    "boolc( i = 1 ) CS strlen( s )",
  ];
  for (const condition of csErrors) {
    it("error, " + condition, () => {
      expect(messages(condition)).to.deep.equal(["CS operands must be character-like (data type C, N, D, T, or STRING)"]);
    });
  }

  const byteErrors = [
    "x BIT-AND x O strlen( s )",
    "( x BIT-AND x ) O strlen( s )",
  ];
  for (const condition of byteErrors) {
    it("error, " + condition, () => {
      expect(messages(condition)).to.deep.equal(["Incompatible types for comparison"]);
    });
  }

  it("error, CS with a parameter typed numeric", () => {
    expect(messages("par CS 'a'", "numeric")).to.have.length(1);
  });

});
