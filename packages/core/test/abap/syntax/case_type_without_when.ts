import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, WHEN must follow CASE TYPE OF directly in classes", () => {
  const method = (body: string): string => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO object.
    DATA obj TYPE REF TO lcl.
${body}
  ENDMETHOD.
ENDCLASS.`;

  const expectError = (abap: string, row: number): void => {
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`CASE must be followed directly by WHEN`]);
    expect(issues[0].getStart().getRow()).to.equal(row);
  };

  const expectNoError = (abap: string): void => {
    expect(runProgram(abap).map(i => i.getMessage())).to.deep.equal([]);
  };

  it("ok, WHEN TYPE", () => {
    expectNoError(method(`CASE TYPE OF ref.
  WHEN TYPE lcl INTO obj.
  WHEN TYPE lcl INTO DATA(inline).
  WHEN OTHERS.
ENDCASE.`));
  });

  it("ok, only WHEN OTHERS", () => {
    expectNoError(method(`CASE TYPE OF ref.
  WHEN OTHERS.
ENDCASE.`));
  });

  it("ok, comment and empty statement before WHEN TYPE", () => {
    expectNoError(method(`CASE TYPE OF ref.
* comment
  " comment
  .
  WHEN TYPE lcl.
ENDCASE.`));
  });

  it("ok, declaration inside the WHEN block", () => {
    expectNoError(method(`CASE TYPE OF ref.
  WHEN TYPE lcl.
    DATA foo TYPE i.
  WHEN OTHERS.
ENDCASE.`));
  });

  it("error, no WHEN", () => {
    expectError(method(`CASE TYPE OF ref.
ENDCASE.`), 12);
  });

  it("error, DATA before the first WHEN TYPE", () => {
    expectError(method(`CASE TYPE OF ref.
  DATA foo TYPE REF TO lcl.
  WHEN TYPE lcl INTO foo.
ENDCASE.`), 12);
  });

  it("error, only DATA", () => {
    expectError(method(`CASE TYPE OF ref.
  DATA foo TYPE REF TO lcl.
ENDCASE.`), 12);
  });

  it("error, nested CASE TYPE OF without WHEN", () => {
    expectError(method(`CASE TYPE OF ref.
  WHEN TYPE lcl.
    CASE TYPE OF ref.
    ENDCASE.
ENDCASE.`), 14);
  });

  it("ok, outside of classes only a warning", () => {
    expectNoError(method(``) + `
FORM run.
  DATA ref TYPE REF TO object.
  CASE TYPE OF ref.
  ENDCASE.
  CASE TYPE OF ref.
    DATA obj TYPE REF TO lcl.
    WHEN TYPE lcl INTO obj.
  ENDCASE.
ENDFORM.`);
  });
});
