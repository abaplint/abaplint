import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {ABAPRelease, Release} from "../../../src/version";

const lcl = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS unit
      IMPORTING iv            TYPE string
      EXPORTING ev            TYPE string
      RETURNING VALUE(result) TYPE string.
    CLASS-METHODS check
      EXPORTING ev            TYPE string
      RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD unit.
  ENDMETHOD.
  METHOD check.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.`;

function messages(abap: string, release?: ABAPRelease): string[] {
  return runProgram(lcl + abap, [], release).map(i => i.getMessage());
}

describe("Syntax - inline declaration in IMPORTING of a functional method call", () => {

  it("source of an assignment", () => {
    expect(messages(`
DATA(lv_unit) = lcl=>unit( EXPORTING iv = \`a\` IMPORTING ev = DATA(lv_ev) ).`)).to.deep.equal([
      `The inline declaration "DATA(LV_EV)" is not possible in this position`]);
  });

  it("operand of a condition", () => {
    expect(messages(`
IF lcl=>check( IMPORTING ev = DATA(lv_ev) ) = abap_true.
ENDIF.`)).to.deep.equal([
      `The inline declaration "DATA(LV_EV)" is not possible in this position`]);
  });

  it("predicative call", () => {
    expect(messages(`
IF lcl=>check( IMPORTING ev = DATA(lv_ev) ).
ENDIF.`)).to.deep.equal([
      `The inline declaration "DATA(LV_EV)" is not possible in this position`]);
  });

  it("FINAL, from 7.57", () => {
    expect(messages(`
DATA(lv_unit) = lcl=>unit( EXPORTING iv = \`a\` IMPORTING ev = FINAL(lv_ev) ).`, Release.v757)).to.deep.equal([
      `The inline declaration "FINAL(LV_EV)" is not possible in this position`]);
  });

  it("standalone call, no issue", () => {
    expect(messages(`
lcl=>unit( EXPORTING iv = \`a\` IMPORTING ev = DATA(lv_ev) ).
CALL METHOD lcl=>unit EXPORTING iv = \`a\` IMPORTING ev = DATA(lv_ev2).
WRITE / lv_ev && lv_ev2.`)).to.deep.equal([]);
  });

  it("declared before the functional call, no issue", () => {
    expect(messages(`
DATA lv_ev TYPE string.
DATA(lv_unit) = lcl=>unit( EXPORTING iv = \`a\` IMPORTING ev = lv_ev ).
DATA(lv_ok) = xsdbool( lcl=>check( IMPORTING ev = lv_ev ) = abap_true ).`)).to.deep.equal([]);
  });

});
