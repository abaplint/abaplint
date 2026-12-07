import {expect} from "chai";
import {runProgram} from "./syntax";
import {Release} from "../../../src/version";

describe("syntax.ts, built-in function as a WHERE operand of LOOP, DELETE and MODIFY before 7.40", () => {
  const program = (code: string): string => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             url  TYPE string,
             name TYPE string,
             len  TYPE i,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    METHODS get_text IMPORTING iv TYPE string RETURNING VALUE(r) TYPE string.
    METHODS run IMPORTING iv_url TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_text.
    r = iv.
  ENDMETHOD.
  METHOD run.
    CONSTANTS lc_name TYPE string VALUE 'A'.
    DATA lt TYPE ty_rows.
    DATA ls TYPE ty_row.
    DATA lv_cond TYPE string.
    ${code}
  ENDMETHOD.
ENDCLASS.`;

  const message = (name: string) => `Built-in function "${name}" cannot be a WHERE operand before 7.40`;

  it("error, LOOP AT ... WHERE", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls WHERE name = to_upper( iv_url ).
    ENDLOOP.`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([message("to_upper")]);
  });

  it("error, LOOP AT ... WHERE, nested in a condition", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls WHERE url = iv_url AND ( len > 2 OR name <> condense( iv_url ) ).
    ENDLOOP.`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([message("condense")]);
  });

  it("error, DELETE itab WHERE", () => {
    const issues = runProgram(program(`DELETE lt WHERE name = to_lower( val = iv_url ).`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([message("to_lower")]);
  });

  it("error, MODIFY itab ... WHERE", () => {
    const issues = runProgram(program(`MODIFY lt FROM ls TRANSPORTING len WHERE name = to_upper( iv_url ).`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([message("to_upper")]);
  });

  it("fine, a variable, a literal, a constant and a functional method call", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls
      WHERE name = iv_url AND url <> 'x' AND name <> lc_name AND url = get_text( iv_url ).
    ENDLOOP.
    DELETE lt WHERE name = iv_url.
    MODIFY lt FROM ls TRANSPORTING len WHERE url = get_text( iv_url ).`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("fine, an older built-in function like strlen( )", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls WHERE len = strlen( iv_url ).
    ENDLOOP.`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("fine, a dynamic WHERE", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls WHERE (lv_cond).
    ENDLOOP.`), [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("fine, v740sp02", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls WHERE name = to_upper( iv_url ).
    ENDLOOP.
    DELETE lt WHERE name = to_lower( iv_url ).
    MODIFY lt FROM ls TRANSPORTING len WHERE name = condense( iv_url ).`), [], Release.v740sp02);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("fine, v750", () => {
    const issues = runProgram(program(`LOOP AT lt INTO ls WHERE name = to_upper( iv_url ).
    ENDLOOP.`), [], Release.v750);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});
