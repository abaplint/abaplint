import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, the type of xsdbool( ) as an actual parameter", () => {
  const program = (type: string, statement: string): string => `
TYPES ty_c1 TYPE c LENGTH 1.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES ty_n4 TYPE n LENGTH 4.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 2,
       END OF ty_s.
TYPES ty_tab TYPE STANDARD TABLE OF ty_c1 WITH DEFAULT KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS e EXPORTING VALUE(p) TYPE ${type}.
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
    RAISE EVENT e EXPORTING p = p.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA flag TYPE ty_c1.
DATA lo TYPE REF TO lcl.

START-OF-SELECTION.
  ${statement}`;

  const expectError = (type: string, statement: string, message = "type not compatible") => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
    expect(issues[0].getMessage()).to.contain(message);
  };

  const expectOk = (type: string, statement: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  const calls = [
    `lcl=>ref( xsdbool( i = 1 ) ).`,
    `lcl=>ref( p = xsdbool( i = 1 ) ).`,
    `lcl=>ref( EXPORTING p = XSDBOOL( NOT i = 1 AND i > 2 ) ).`,
    `lcl=>val( xsdbool( i = 1 ) ).`,
    `i = lcl=>func( xsdbool( i = 1 ) ).`,
    `CALL METHOD lcl=>ref EXPORTING p = xsdbool( i = 1 ).`,
    `lo = NEW lcl( xsdbool( i = 1 ) ).`,
    `lo = NEW #( p = xsdbool( i = 1 ) ).`,
    `CREATE OBJECT lo EXPORTING p = xsdbool( i = 1 ).`,
  ];

  for (const statement of calls) {
    for (const type of ["string", "ty_c4"]) {
      it(`ok, ${statement} for type ${type}`, () => {
        expectOk(type, statement);
      });
    }

    it(`error, ${statement} for the generic type n`, () => {
      expectError("n", statement);
    });
  }

  for (const type of ["ty_c1", "c", "ty_n4", "d", "t", "csequence", "clike", "simple", "any", "data"]) {
    it(`ok, type ${type}`, () => {
      expectOk(type, `lcl=>ref( xsdbool( i = 1 ) ).`);
    });
  }

  for (const type of ["xstring", "ty_s", "ty_tab", "REF TO data"]) {
    it(`error, type ${type}`, () => {
      expectError(type, `lcl=>ref( xsdbool( i = 1 ) ).`);
    });
  }

  for (const type of ["string", "ty_c4"]) {
    it(`error, a field of type c LENGTH 1 for type ${type}`, () => {
      expectError(type, `lcl=>ref( flag ).`);
    });

    it(`error, xsdbool( ) in parentheses for type ${type}`, () => {
      expectError(type, `lcl=>ref( ( xsdbool( i = 1 ) ) ).`);
    });
  }

  it("ok, boolc( ) for the generic type n", () => {
    expectOk("n", `lcl=>ref( boolc( i = 1 ) ).`);
  });
});
