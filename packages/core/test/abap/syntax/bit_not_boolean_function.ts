import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
DATA i TYPE i.
DATA s TYPE string.
DATA c TYPE c LENGTH 4.
DATA x TYPE x LENGTH 2.
DATA hexs TYPE STANDARD TABLE OF xstring WITH DEFAULT KEY.
`;

const BIT_NOT = "BIT-NOT only valid for XSTRING or HEX";
const ARITHMETIC = "Bit operations cannot be combined with an arithmetic calculation";

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, BIT-NOT in front of boolc( ) and xsdbool( )", () => {
  for (const name of ["boolc", "xsdbool"]) {
    const invalid = [
      `x = BIT-NOT ${name}( i = 1 ).`,
      `s = BIT-NOT ${name}( i = 1 ).`,
      `c = BIT-NOT ${name}( i = 1 ).`,
      `DATA(y) = BIT-NOT ${name}( i = 1 ).`,
      `x = BIT-NOT BIT-NOT ${name}( i = 1 ).`,
      `x = BIT-NOT ( ${name}( i = 1 ) ).`,
      `x = x BIT-AND BIT-NOT ${name}( i = 1 ).`,
      `x = BIT-NOT ${name}( i = 1 ) BIT-AND x.`,
      `s = BIT-NOT ${name}( i = 1 ) && 'a'.`,
      `s = 'a' && BIT-NOT ${name}( i = 1 ).`,
      `IF BIT-NOT ${name}( i = 1 ) = x.\nENDIF.`,
      `IF BIT-NOT ${name}( i = 1 ) O x.\nENDIF.`,
      `CASE BIT-NOT ${name}( i = 1 ).\n  WHEN x.\nENDCASE.`,
      `s = |{ BIT-NOT ${name}( i = 1 ) }|.`,
      `x = CONV #( BIT-NOT ${name}( i = 1 ) ).`,
      `x = EXACT #( BIT-NOT ${name}( i = 1 ) ).`,
      `x = COND #( WHEN i = 1 THEN BIT-NOT ${name}( i = 1 ) ).`,
      `APPEND BIT-NOT ${name}( i = 1 ) TO hexs.`,
    ];
    for (const code of invalid) {
      it(`error, not byte-like, ${code}`, () => {
        expect(messages(code)).to.deep.equal([BIT_NOT]);
      });
    }

    const arithmetic = [
      `x = - BIT-NOT ${name}( i = 1 ).`,
      `x = BIT-NOT ${name}( i = 1 ) + 1.`,
      `x = 1 + BIT-NOT ${name}( i = 1 ).`,
    ];
    for (const code of arithmetic) {
      it(`error, arithmetic calculation, ${code}`, () => {
        expect(messages(code)).to.deep.equal([ARITHMETIC]);
      });
    }

    it(`the condition and what follows are checked, ${name}`, () => {
      expect(messages(`x = BIT-NOT ${name}( unknown_name = 1 ).`).join()).to.contain("unknown_name");
      expect(messages(`x = x BIT-AND BIT-NOT ${name}( unknown_name = 1 ).`).join()).to.contain("unknown_name");
    });
  }

  const valid = [
    "x = BIT-NOT x.",
    "x = BIT-NOT boolx( bool = i = 1 bit = 1 ).",
    "x = BIT-NOT BIT-NOT boolx( bool = i = 1 bit = 1 ).",
    "x = BIT-NOT CONV xstring( xsdbool( i = 1 ) ).",
    "x = BIT-NOT COND #( WHEN xsdbool( i = 1 ) = 'X' THEN x ).",
  ];
  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }
});
