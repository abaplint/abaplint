import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES ty_hex TYPE x LENGTH 4.
TYPES: BEGIN OF ty_row,
         a TYPE x LENGTH 4,
       END OF ty_row.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA i TYPE i.
DATA s TYPE string.
DATA c TYPE c LENGTH 4.
DATA x TYPE x LENGTH 4.
DATA row TYPE ty_row.
DATA rows TYPE ty_rows.
DATA sorted TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY a.
DATA hexs TYPE STANDARD TABLE OF xstring WITH DEFAULT KEY.
FIELD-SYMBOLS <any> TYPE any.
`;

const BIT_NOT = "BIT-NOT only valid for XSTRING or HEX";
const ARITHMETIC = "Bit operations cannot be combined with an arithmetic calculation";

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, BIT-NOT in front of a constructor expression", () => {
  const valid = [
    "x = BIT-NOT CONV xstring( x ).",
    "x = BIT-NOT CONV ty_hex( c ).",
    "x = BIT-NOT CONV xstring( LET z = x IN z ).",
    "x = BIT-NOT CONV xstring( x BIT-AND x ).",
    "x = BIT-NOT VALUE xstring( ).",
    "x = BIT-NOT COND xstring( WHEN i = 1 THEN x ).",
    "x = BIT-NOT COND #( WHEN i = 1 THEN x ).",
    "x = BIT-NOT SWITCH xstring( i WHEN 1 THEN x ).",
    "x = BIT-NOT SWITCH #( i WHEN 1 THEN x ).",
    "x = BIT-NOT REDUCE xstring( INIT r = VALUE xstring( ) FOR j = 1 UNTIL j > 2 NEXT r = x ).",
    "x = BIT-NOT REDUCE #( INIT r = x FOR j = 1 UNTIL j > 2 NEXT r = x ).",
    "x = BIT-NOT EXACT xstring( x ).",
    "x = BIT-NOT EXACT #( x ).",
    "x = BIT-NOT BIT-NOT CONV xstring( x ).",
    "x = x BIT-AND BIT-NOT CONV xstring( x ).",
    "x = BIT-NOT CONV ty_hex( c ) BIT-AND x.",
    "x = BIT-NOT COND #( WHEN i = 1 THEN x ) BIT-OR x.",
    // the type of # is not the one of the target
    "c = BIT-NOT COND #( WHEN i = 1 THEN x ).",
    "c = BIT-NOT EXACT #( x ).",
    "c = BIT-NOT CONV xstring( x ).",
    "<any> = BIT-NOT CONV xstring( x ).",
    "DATA(y) = BIT-NOT CONV xstring( x ).",
    "DATA(y) = BIT-NOT COND #( WHEN i = 1 THEN x ).",
    "DATA(y) = BIT-NOT EXACT #( x ).",
    "IF BIT-NOT CONV xstring( x ) = x.\nENDIF.",
    "IF BIT-NOT CONV xstring( x ) O x.\nENDIF.",
    "CASE BIT-NOT CONV xstring( x ).\n  WHEN x.\nENDCASE.",
    "s = |{ BIT-NOT CONV xstring( x ) }|.",
    "APPEND BIT-NOT CONV xstring( x ) TO hexs.",
    "x = EXACT #( BIT-NOT CONV xstring( x ) ).",
    "x = CONV #( BIT-NOT CONV xstring( x ) ).",
  ];
  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  const invalid = [
    "x = BIT-NOT CONV string( x ).",
    "x = BIT-NOT CONV i( x ).",
    "x = BIT-NOT CONV utclong( s ).",
    "x = BIT-NOT VALUE string( ).",
    "x = BIT-NOT VALUE i( ).",
    "x = BIT-NOT VALUE ty_row( ).",
    "x = BIT-NOT VALUE ty_rows( ).",
    "x = BIT-NOT COND string( WHEN i = 1 THEN c ).",
    "x = BIT-NOT COND #( WHEN i = 1 THEN c ).",
    "x = BIT-NOT SWITCH i( i WHEN 1 THEN 2 ).",
    "x = BIT-NOT SWITCH #( i WHEN 1 THEN c ).",
    "x = BIT-NOT REDUCE i( INIT r = 0 FOR j = 1 UNTIL j > 2 NEXT r = r + 1 ).",
    "x = BIT-NOT REDUCE #( INIT r = c FOR j = 1 UNTIL j > 2 NEXT r = c ).",
    "x = BIT-NOT EXACT string( c ).",
    "x = BIT-NOT EXACT #( c ).",
    "x = BIT-NOT CORRESPONDING ty_row( row ).",
    "x = BIT-NOT CORRESPONDING ty_rows( rows ).",
    "x = BIT-NOT FILTER #( sorted WHERE a = x ).",
    "x = BIT-NOT BIT-NOT CONV string( x ).",
    "x = x BIT-AND BIT-NOT CONV string( x ).",
    "x = BIT-NOT CONV string( x ) BIT-AND x.",
    "DATA(y) = BIT-NOT COND #( WHEN i = 1 THEN c ).",
    "s = BIT-NOT CONV string( x ) && 'a'.",
    "IF BIT-NOT CONV string( x ) = x.\nENDIF.",
  ];
  for (const code of invalid) {
    it(`error, not byte-like, ${code}`, () => {
      expect(messages(code)).to.deep.equal([BIT_NOT]);
    });
  }

  const underivable: [string, string][] = [
    ["CONV", "x = BIT-NOT CONV #( x )."],
    ["CONV", "x = BIT-NOT CONV #( c )."],
    ["CONV", "c = BIT-NOT CONV #( x )."],
    ["CONV", "<any> = BIT-NOT CONV #( x )."],
    ["CONV", "DATA(y) = BIT-NOT CONV #( x )."],
    ["CONV", "x = x BIT-AND BIT-NOT CONV #( x )."],
    ["CONV", "x = BIT-NOT CONV #( x ) BIT-AND x."],
    ["CONV", "IF BIT-NOT CONV #( x ) = x.\nENDIF."],
    ["VALUE", "x = BIT-NOT VALUE #( )."],
    ["VALUE", "DATA(y) = BIT-NOT VALUE #( )."],
    ["CONV", "s = |{ BIT-NOT CONV #( x ) }|."],
    ["VALUE", "s = |{ x BIT-AND BIT-NOT VALUE #( ) }|."],
    ["CORRESPONDING", "x = BIT-NOT CORRESPONDING #( row )."],
  ];
  for (const [keyword, code] of underivable) {
    it(`error, no type for #, ${code}`, () => {
      expect(messages(code)).to.deep.equal([`No type can be derived for "${keyword} #" as the operand of BIT-NOT`]);
    });
  }

  const arithmetic = [
    "x = - BIT-NOT CONV xstring( x ).",
    "x = BIT-NOT CONV xstring( x ) + 1.",
    "x = 1 + BIT-NOT CONV xstring( x ).",
  ];
  for (const code of arithmetic) {
    it(`error, arithmetic calculation, ${code}`, () => {
      expect(messages(code)).to.deep.equal([ARITHMETIC]);
    });
  }

  it("error, the operands of the constructor expression are checked", () => {
    const found = messages("x = BIT-NOT CONV xstring( nonexisting ).");
    expect(found.length).to.equal(1);
    expect(found[0]).to.contain("nonexisting");
  });

  it("error, IS INITIAL and WHEN take no bit expression", () => {
    expect(messages("IF BIT-NOT CONV xstring( x ) IS INITIAL.\nENDIF.").length).to.equal(1);
    expect(messages("CASE x.\n  WHEN BIT-NOT CONV xstring( x ).\nENDCASE.").length).to.equal(1);
  });
});
