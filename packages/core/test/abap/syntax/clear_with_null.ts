import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, CLEAR WITH NULL", () => {
  const declarations = `
DATA c TYPE c LENGTH 10.
DATA x TYPE x LENGTH 10.
DATA i TYPE i.
DATA s TYPE string.
DATA xs TYPE xstring.
DATA ref TYPE REF TO i.
DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA hl TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA: BEGIN OF flat, a TYPE c, b TYPE i, END OF flat.
DATA: BEGIN OF deep, a TYPE string, END OF deep.
FIELD-SYMBOLS <any> TYPE any.
`;

  const expectError = (code: string, message: string) => {
    const issues = runProgram(declarations + code);
    expect(issues.length).to.equal(1, issues[0]?.getMessage());
    expect(issues[0].getMessage()).to.equal(message);
  };

  const expectOk = (code: string) => {
    const issues = runProgram(declarations + code);
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  const inMethod = (code: string): string => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${code}
  ENDMETHOD.
ENDCLASS.`;

  const deep = (name: string): string => `CLEAR WITH NULL needs a flat data object, "${name}" is deep`;
  const oo = "CLEAR WITH NULL is not allowed in the OO context";

  it("ok, flat data objects", () => {
    expectOk(`CLEAR c WITH NULL.
CLEAR x WITH NULL.
CLEAR i WITH NULL.
clear c with null.
CLEAR c+1(2) WITH NULL.
CLEAR flat WITH NULL.
CLEAR <any> WITH NULL.
CLEAR hl WITH NULL.
CLEAR: c WITH NULL, x WITH NULL.`);
  });

  it("ok, in a form", () => {
    expectOk(`FORM foo.
  CLEAR c WITH NULL.
ENDFORM.`);
  });

  it("ok, after a class", () => {
    expectOk(inMethod(`RETURN.`) + `
START-OF-SELECTION.
  CLEAR c WITH NULL.`);
  });

  it("ok, a field named null", () => {
    expectOk(`DATA null TYPE c LENGTH 1.
CLEAR c WITH NULL.
CLEAR c WITH null IN CHARACTER MODE.
CLEAR c WITH null+0(1).`);
  });

  it("error, NULL with a mode is a data object", () => {
    expectError(`CLEAR c WITH NULL IN CHARACTER MODE.`, `"NULL" not found, findTop`);
  });

  it("error, unknown target", () => {
    expectError(`CLEAR zzz WITH NULL.`, `"zzz" not found, Target`);
  });

  it("error, string", () => {
    expectError(`CLEAR s WITH NULL.`, deep("s"));
  });

  it("error, xstring", () => {
    expectError(`CLEAR xs WITH NULL.`, deep("xs"));
  });

  it("error, reference", () => {
    expectError(`CLEAR ref WITH NULL.`, deep("ref"));
  });

  it("error, table", () => {
    expectError(`CLEAR tab WITH NULL.`, deep("tab"));
  });

  it("error, body of a table with header line", () => {
    expectError(`CLEAR hl[] WITH NULL.`, deep("hl[]"));
  });

  it("error, deep structure", () => {
    expectError(`CLEAR deep WITH NULL.`, deep("deep"));
  });

  it("error, in a method", () => {
    expectError(inMethod(`CLEAR c WITH NULL.`), oo);
  });

  it("error, in a method with a field named null", () => {
    expectError(inMethod(`DATA null TYPE c LENGTH 1.
    CLEAR c WITH null.`), oo);
  });
});
