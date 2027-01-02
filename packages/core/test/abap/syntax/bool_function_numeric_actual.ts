import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, boolc( ) and xsdbool( ) passed to a parameter of a method", () => {
  const program = (type: string, statement: string): string => `
TYPES ty_p TYPE p LENGTH 5 DECIMALS 2.
TYPES ty_c1 TYPE c LENGTH 1.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS ref IMPORTING p TYPE ${type}.
    CLASS-METHODS val IMPORTING VALUE(p) TYPE ${type}.
    CLASS-METHODS func IMPORTING p TYPE ${type} RETURNING VALUE(r) TYPE i.
    METHODS constructor IMPORTING p TYPE ${type}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD ref.
  ENDMETHOD.
  METHOD val.
  ENDMETHOD.
  METHOD func.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA txt TYPE c LENGTH 4.

START-OF-SELECTION.
  ${statement}`;

  const expectError = (type: string, statement: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
    expect(issues[0].getMessage()).to.equal(`The result of a string expression cannot be passed to parameter "P"`);
  };

  const expectOk = (type: string, statement: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  const functions = ["boolc( i = 1 )", "xsdbool( i = 1 )"];

  for (const type of ["i", "int8", "f", "decfloat16", "decfloat34", "decfloat", "numeric", "p", "ty_p"]) {
    for (const actual of [...functions, "to_upper( txt )"]) {
      it(`error, ${actual} for type ${type}`, () => {
        expectError(type, `lcl=>ref( ${actual} ).`);
      });
    }
  }

  for (const actual of functions) {
    for (const statement of [
      `lcl=>ref( p = ${actual} ).`,
      `lcl=>ref( EXPORTING p = ${actual} ).`,
      `lcl=>val( ${actual} ).`,
      `i = lcl=>func( ${actual} ).`,
      `CALL METHOD lcl=>ref( ${actual} ).`,
      `CALL METHOD lcl=>ref EXPORTING p = ${actual}.`,
      `DATA(lo) = NEW lcl( p = ${actual} ).`,
      `lcl=>ref( ${actual} && txt ).`,
      `lcl=>ref( txt && ${actual} ).`,
    ]) {
      it(`error, ${statement}`, () => {
        expectError("int8", statement);
      });
    }

    for (const type of ["ty_c1", "c", "csequence", "clike", "simple", "any", "data"]) {
      it(`ok, ${actual} for type ${type}`, () => {
        expectOk(type, `lcl=>ref( ${actual} ).`);
      });
    }

    it(`ok, CONV i( ${actual} )`, () => {
      expectOk("i", `lcl=>ref( CONV i( ${actual} ) ).`);
    });
  }

  it("ok, boolc( ) for type string", () => {
    expectOk("string", `lcl=>ref( boolc( i = 1 ) ).`);
  });

  it("ok, a method with a numeric result", () => {
    expectOk("i", `lcl=>ref( lcl=>func( i ) ).`);
  });
});
