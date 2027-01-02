import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES x2t TYPE x LENGTH 2.
TYPES: BEGIN OF ty_s, f TYPE i, x TYPE x2t, END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    CLASS-DATA sattr TYPE i.
    CLASS-METHODS get RETURNING VALUE(r) TYPE i.
    CLASS-METHODS geti IMPORTING a TYPE i RETURNING VALUE(r) TYPE i.
    CLASS-METHODS getx RETURNING VALUE(r) TYPE x2t.
    CLASS-METHODS gets RETURNING VALUE(r) TYPE ty_s.
    METHODS inst RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD geti.
  ENDMETHOD.
  METHOD getx.
  ENDMETHOD.
  METHOD gets.
  ENDMETHOD.
  METHOD inst.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA df TYPE decfloat34.
DATA a TYPE f.
DATA x2 TYPE x LENGTH 2.
DATA xstr TYPE xstring.
DATA str TYPE string.
DATA c10 TYPE c LENGTH 10.
DATA s TYPE ty_s.
DATA r TYPE REF TO i.
DATA lo TYPE REF TO lcl.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <xs> TYPE xsequence.
FIELD-SYMBOLS <any> TYPE any.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, EXACT, operands of a lossless calculation", () => {
  const notAllowed: {[code: string]: string} = {
    // functions
    "p = EXACT #( sqrt( p ) ).": "function sqrt( )",
    "p = EXACT #( p + SQRT( p ) ).": "function sqrt( )",
    "df = EXACT #( log10( df ) ).": "function log10( )",
    "i = EXACT #( ipow( base = i exp = 2 ) ).": "function ipow( )",
    "i = EXACT #( strlen( str ) ).": "function strlen( )",
    "i = EXACT #( - strlen( str ) ).": "function strlen( )",
    "i = EXACT #( lines( tab ) + 1 ).": "function lines( )",
    "i = EXACT #( find( val = str sub = `a` ) ).": "function find( )",
    "IF EXACT i( strlen( str ) ) = 1. ENDIF.": "function strlen( )",
    "DATA(y) = EXACT #( sqrt( p ) ).": "function sqrt( )",
    // method calls
    "i = EXACT #( lcl=>get( ) + 1 ).": "method call lcl=>get( )",
    "i = EXACT i( 1 + lcl=>get( ) ).": "method call lcl=>get( )",
    "i = EXACT #( - lcl=>get( ) ).": "method call lcl=>get( )",
    "i = EXACT #( i * ( 1 + lcl=>get( ) ) ).": "method call lcl=>get( )",
    "i = EXACT #( lo->inst( ) + 1 ).": "method call lo->inst( )",
    "i = EXACT #( lcl=>gets( )-f + 1 ).": "method call lcl=>gets( )",
    "i = EXACT #( NEW lcl( )->attr + 1 ).": "method call NEW lcl( )",
    "i = EXACT #( i + lcl=>getx( ) ).": "method call lcl=>getx( )",
    // table expressions and constructor expressions
    "i = EXACT #( tab[ 1 ] + 1 ).": "table expression tab[ 1 ]",
    "i = EXACT #( CONV i( p ) + 1 ).": "constructor expression CONV",
    "i = EXACT #( i + CONV i( x2 ) ).": "constructor expression CONV",
    "i = EXACT #( COND i( WHEN i = 1 THEN 2 ) + 1 ).": "constructor expression COND",
    "i = EXACT #( EXACT i( p ) + 1 ).": "constructor expression EXACT",
    // the arguments of the functions belong to the calculation
    "p = EXACT #( abs( sqrt( p ) ) ).": "function sqrt( )",
    "p = EXACT #( abs( lcl=>get( ) ) ).": "method call lcl=>get( )",
    "p = EXACT #( abs( i DIV 2 ) ).": "operator DIV",
    "p = EXACT #( abs( tab[ 1 ] ) ).": "table expression tab[ 1 ]",
    "p = EXACT #( round( val = lcl=>get( ) dec = 1 ) ).": "method call lcl=>get( )",
    "p = EXACT #( round( val = p dec = strlen( str ) ) ).": "function strlen( )",
    "p = EXACT #( round( val = p dec = i DIV 2 ) ).": "operator DIV",
    "i = EXACT #( nmax( val1 = lcl=>get( ) val2 = 1 ) ).": "method call lcl=>get( )",
  };

  for (const [code, text] of Object.entries(notAllowed)) {
    it(`error, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(`EXACT, ${text}`);
      expect(found[0]).to.contain("cannot be used in a lossless calculation");
    });
  }

  const hex = [
    "x2 = EXACT #( i + 1 ).",
    "x2 = EXACT #( - i ).",
    "x2 = EXACT #( abs( i ) ).",
    "x2 = EXACT x2t( i + 1 ).",
    "s-x = EXACT #( i + 1 ).",
    "<x> = EXACT #( i + 1 ).",
    "<xs> = EXACT #( i + 1 ).",
    "i = EXACT #( x2 + 1 ).",
    "i = EXACT #( - x2 ).",
    "i = EXACT #( i + ( x2 ) ).",
    "i = EXACT #( i + x2(1) ).",
    "i = EXACT #( s-x + 1 ).",
    "i = EXACT #( i + <x> ).",
    "i = EXACT #( i + <xs> ).",
    "p = EXACT #( abs( x2 ) ).",
    "i = EXACT #( nmax( val1 = x2 val2 = 1 ) ).",
    "DATA(y) = EXACT #( x2 + 1 ).",
  ];

  for (const code of hex) {
    it(`error, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain("type x cannot be used in a lossless calculation");
    });
  }

  const floats = [
    "p = EXACT #( abs( a ) ).",
    "a = EXACT #( abs( i ) ).",
    "df = EXACT #( a + df ).",
    "df = EXACT #( df + abs( a ) ).",
    "p = EXACT #( nmax( val1 = a val2 = 1 ) ).",
  ];

  for (const code of floats) {
    it(`error, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain("type f cannot be used in a lossless calculation");
    });
  }

  const valid = [
    "p = EXACT #( abs( p ) + sign( p ) ).",
    "p = EXACT #( ceil( p ) - floor( p ) ).",
    "p = EXACT #( trunc( p ) * frac( p ) ).",
    "p = EXACT #( round( val = p dec = 1 ) ).",
    "p = EXACT #( rescale( val = p prec = 3 ) ).",
    "p = EXACT #( round( val = p dec = i + 1 ) ).",
    "p = EXACT #( round( val = p dec = abs( i ) ) ).",
    "p = EXACT #( round( val = p dec = 1 mode = cl_abap_math=>round_half_up ) ).",
    "i = EXACT #( nmax( val1 = i val2 = 2 ) ).",
    "i = EXACT #( nmin( val1 = i val2 = 2 ) + 1 ).",
    // a single operand is a lossless assignment
    "i = EXACT #( lcl=>get( ) ).",
    "i = EXACT #( lcl=>geti( i DIV 2 ) ).",
    "i = EXACT #( lcl=>gets( )-f ).",
    "i = EXACT #( NEW lcl( )->inst( ) ).",
    "i = EXACT #( tab[ 1 ] ).",
    "i = EXACT #( tab[ strlen( str ) ] ).",
    "i = EXACT #( CONV i( lcl=>get( ) ) ).",
    "x2 = EXACT #( lcl=>getx( ) ).",
    "c10 = EXACT #( to_upper( c10 ) ).",
    "c10 = EXACT #( substring( val = c10 len = strlen( c10 ) ) ).",
    "str = EXACT #( |{ lcl=>get( ) + 1 }| ).",
    // data objects
    "i = EXACT #( lo->attr + lcl=>sattr ).",
    "i = EXACT #( s-f + r->* ).",
    "i = EXACT #( i + <any> ).",
    "<any> = EXACT #( i + 1 ).",
    "i = EXACT #( i + c10 ).",
    // LET and what is around EXACT are not part of the calculation
    "i = EXACT #( LET h = lcl=>get( ) IN h + 1 ).",
    "i = EXACT #( LET h = i DIV 2 IN h + 1 ).",
    "i = lcl=>get( ) + EXACT #( i + 1 ).",
    "i = EXACT i( i + 1 ) + lcl=>get( ).",
    "x2 = EXACT i( i + 1 ).",
    // xstring and bit expressions
    "xstr = EXACT #( i + 1 ).",
    "xstr = EXACT #( abs( i ) ).",
    "i = EXACT #( xstr + 1 ).",
    "x2 = EXACT #( x2 BIT-AND x2 ).",
    "x2 = EXACT #( BIT-NOT x2 ).",
    "x2 = EXACT #( x2 BIT-AND lcl=>getx( ) ).",
    "xstr = EXACT #( bit-set( strlen( str ) ) ).",
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  it("an operand with an error of its own is reported once", () => {
    const found = messages("i = EXACT #( zzz + 1 ).");
    expect(found.length).to.equal(1);
    expect(found[0]).to.contain("zzz");
  });

  it("ok, a method named like a numeric function is a single operand", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS strlen IMPORTING a TYPE i RETURNING VALUE(r) TYPE i.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD strlen.
  ENDMETHOD.
  METHOD run.
    DATA i TYPE i.
    i = EXACT #( strlen( i ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.length).to.equal(0);
  });
});
