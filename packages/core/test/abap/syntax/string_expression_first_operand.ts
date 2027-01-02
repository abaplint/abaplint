import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, string expressions with a first operand of more than one node", () => {
  const program = (type: string, statement: string): string => `
TYPES ty_c4 TYPE c LENGTH 4.
TYPES ty_n4 TYPE n LENGTH 4.
TYPES ty_p5 TYPE p LENGTH 5.
TYPES: BEGIN OF ty_flat,
         a TYPE c LENGTH 4,
         b TYPE c LENGTH 2,
       END OF ty_flat.
TYPES ty_tab TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS ref IMPORTING p TYPE ${type}.
    CLASS-METHODS val IMPORTING VALUE(p) TYPE ${type}.
    CLASS-METHODS func IMPORTING p TYPE ${type} RETURNING VALUE(r) TYPE i.
    CLASS-METHODS flat RETURNING VALUE(r) TYPE ty_flat.
    CLASS-METHODS dref RETURNING VALUE(r) TYPE REF TO string.
    METHODS constructor IMPORTING p TYPE ${type}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD ref.
  ENDMETHOD.
  METHOD val.
  ENDMETHOD.
  METHOD func.
  ENDMETHOD.
  METHOD flat.
  ENDMETHOD.
  METHOD dref.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA txt TYPE c LENGTH 4.
DATA str TYPE string.
DATA ref TYPE REF TO string.
DATA lo TYPE REF TO lcl.

START-OF-SELECTION.
  ${statement}`;

  const expectError = (type: string, statement: string, message: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
    expect(issues[0].getMessage()).to.contain(message);
  };

  const expectOk = (type: string, statement: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  const actuals = [
    "txt && txt",
    "xsdbool( i = 1 ) && txt",
    "boolc( i = 1 ) && txt",
    "xsdbool( i = 1 ) && boolc( i = 1 )",
    "xsdbool( i = 1 ) && txt && str",
    "CONV string( i ) && txt",
    "COND string( WHEN i = 1 THEN txt ) && txt",
    "ref->* && txt",
    "CAST string( ref )->* && txt",
    "lcl=>flat( )-a && txt",
    "lcl=>dref( )->* && txt",
  ];

  for (const actual of actuals) {
    for (const type of ["string", "ty_c4", "c", "csequence", "clike", "simple", "any", "ty_n4", "n", "d", "t"]) {
      it(`ok, ${actual} for type ${type}`, () => {
        expectOk(type, `lcl=>ref( ${actual} ).`);
      });
    }

    for (const type of ["i", "int8", "ty_p5", "f", "decfloat34", "numeric", "decfloat", "p"]) {
      it(`error, ${actual} for type ${type}`, () => {
        expectError(type, `lcl=>ref( ${actual} ).`, `The result of a string expression cannot be passed to parameter "P"`);
      });
    }

    for (const type of ["xstring", "xsequence", "ty_flat", "ty_tab", "REF TO data"]) {
      it(`error, ${actual} for type ${type}`, () => {
        expectError(type, `lcl=>ref( ${actual} ).`, "type not compatible");
      });
    }
  }

  for (const statement of [
    "lcl=>ref( p = xsdbool( i = 1 ) && txt ).",
    "lcl=>ref( EXPORTING p = xsdbool( i = 1 ) && txt ).",
    "lcl=>val( xsdbool( i = 1 ) && txt ).",
    "i = lcl=>func( xsdbool( i = 1 ) && txt ).",
    "CALL METHOD lcl=>ref EXPORTING p = xsdbool( i = 1 ) && txt.",
    "lo = NEW #( xsdbool( i = 1 ) && txt ).",
    "CREATE OBJECT lo EXPORTING p = xsdbool( i = 1 ) && txt.",
  ]) {
    it(`ok, ${statement}`, () => {
      expectOk("ty_c4", statement);
    });
  }

  for (const name of ["boolc", "xsdbool"]) {
    it(`ok, ${name}( ) && txt has the type string`, () => {
      expectOk("i", `DATA(a) = ${name}( i = 1 ) && txt.
  ref = REF #( a ).`);
    });

    it(`error, unknown name behind ${name}( ) &&`, () => {
      expectError("i", `str = ${name}( i = 1 ) && unknown_name.`, "unknown_name");
    });

    it(`error, reference behind ${name}( ) &&`, () => {
      expectError("i", `str = ${name}( i = 1 ) && ref.`, "A reference cannot be an operand");
    });
  }
});
