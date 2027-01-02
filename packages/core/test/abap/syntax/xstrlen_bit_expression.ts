import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING p TYPE xstring RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA s TYPE string.
`;

const MESSAGE = `A bit expression cannot be the argument of the numeric function "xstrlen"`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, a bit expression as the argument of xstrlen( )", () => {
  const errors = [
    `i = xstrlen( x BIT-AND x ).`,
    `i = xstrlen( BIT-NOT x ).`,
    `i = xstrlen( bit-set( 1 ) ).`,
    `i = xstrlen( boolx( bool = i = 1 bit = 1 ) ).`,
    `i = xstrlen( BIT-NOT bit-set( 1 ) ).`,
    `i = xstrlen( bit-set( 1 ) BIT-OR x ).`,
    `x = xstrlen( BIT-NOT x ).`,
    `DATA(n) = xstrlen( x BIT-AND x ).`,
    `i = xstrlen( xs ) + xstrlen( boolx( bool = i = 1 bit = 1 ) ).`,
    `s = |{ xstrlen( x BIT-AND x ) }|.`,
    `x = bit-set( xstrlen( x BIT-AND x ) ).`,
    `IF xstrlen( x BIT-AND x ) > 0.
ENDIF.`,
  ];
  for (const code of errors) {
    it(`error, ${code}`, () => {
      expect(messages(code)).to.deep.equal([MESSAGE]);
    });
  }

  const valid = [
    `i = xstrlen( x ).`,
    `i = xstrlen( xs ).`,
    `i = xstrlen( CONV xstring( x BIT-AND x ) ).`,
    `i = xstrlen( CONV xstring( bit-set( 1 ) ) ).`,
    `x = bit-set( xstrlen( xs ) + 1 ).`,
    // the argument of a method is not part of a calculation
    `i = lcl=>m( x BIT-AND x ).`,
    `i = lcl=>m( bit-set( 1 ) ).`,
    `i = lcl=>m( boolx( bool = i = 1 bit = 1 ) ).`,
  ];
  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  it("abs( ) keeps its message for the numeric parameter", () => {
    const message = `A bit expression cannot be passed to the numeric parameter "VAL" of "abs"`;
    expect(messages(`i = abs( x BIT-AND x ).`)).to.deep.equal([message]);
  });
});
