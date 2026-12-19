import {expect} from "chai";
import {runProgram} from "./syntax";

const program = (body: string): string => `
REPORT zcompare_function.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS str RETURNING VALUE(result) TYPE string.
    CLASS-METHODS num RETURNING VALUE(result) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD str.
  ENDMETHOD.
  METHOD num.
  ENDMETHOD.
ENDCLASS.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA i TYPE i.
DATA x TYPE x LENGTH 4.
DATA b TYPE c LENGTH 1.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
START-OF-SELECTION.
${body}`;

const issuesOf = (body: string) => runProgram(program(body)).map(i => i.getMessage());

const message = (name: string, kind: string) =>
  `Numeric function "${name}" cannot be compared with a ${kind} expression`;

describe("syntax.ts, numeric built-in function compared with a character-like or bit expression", () => {

  const character: [string, string][] = [
    ["strlen", "s && s = strlen( s )"],
    ["abs", "s && s EQ abs( i )"],
    ["strlen", "|a{ i }| < strlen( s )"],
    ["lines", "to_upper( s ) <> lines( itab )"],
    ["numofchar", "boolc( i = 1 ) >= numofchar( s )"],
    ["strlen", "xsdbool( i = 1 ) = strlen( s )"],
    ["strlen", "strlen( s ) = s && s"],
    ["abs", "abs( i ) EQ |a|"],
    ["find", "s && s = find( val = s sub = `a` )"],
    ["count", "s && s = count( val = s sub = `a` )"],
    ["ipow", "s && s = ipow( base = i exp = 2 )"],
    ["strlen", "s && s = strlen( lcl=>str( ) )"],
    ["abs", "s && s = abs( lcl=>num( ) )"],
    ["strlen", "'a' & 'b' && s = strlen( s )"],
    ["strlen", "s && s = ( strlen( s ) )"],
    ["strlen", "s && s BETWEEN strlen( s ) AND c"],
    ["strlen", "c BETWEEN s && s AND strlen( s )"],
    ["strlen", "c BETWEEN strlen( s ) AND s && s"],
    ["strlen", "strlen( s ) NOT BETWEEN s && s AND c"],
    ["sqrt", "i = 1 AND NOT |a| = sqrt( i )"],
  ];
  for (const [name, condition] of character) {
    it(`error, ${condition}`, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([message(name, "character-like")]);
    });
  }

  const bit: [string, string][] = [
    ["xstrlen", "x BETWEEN x BIT-AND x AND xstrlen( x )"],
    ["strlen", "strlen( s ) BETWEEN c AND x BIT-OR x"],
    ["xstrlen", "bit-set( 1 ) = xstrlen( x )"],
    ["strlen", "boolx( bool = i = 1 bit = 1 ) = strlen( s )"],
    ["xstrlen", "x BIT-AND x = xstrlen( x )"],
    ["xstrlen", "x BIT-AND x = ( xstrlen( x ) )"],
    ["xstrlen", "BIT-NOT x = xstrlen( x )"],
  ];
  for (const [name, condition] of bit) {
    it(`error, ${condition}`, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([message(name, "bit")]);
    });
  }

  for (const statement of [
    "b = xsdbool( s && s = strlen( s ) ).",
    "i = COND #( WHEN s && s = strlen( s ) THEN 1 ).",
    "WHILE s && s = strlen( s ).\nENDWHILE.",
  ]) {
    it(`error, ${statement}`, () => {
      expect(issuesOf(statement)).to.deep.equal([message("strlen", "character-like")]);
    });
  }

  for (const condition of [
    "c = strlen( s )",
    "x = xstrlen( x )",
    "strlen( s ) = strlen( c )",
    "'a' & 'b' = strlen( s )",
    "( c ) = strlen( s )",
    "c+1(1) = strlen( s )",
    "lcl=>str( ) = strlen( s )",
    "CONV string( s && s ) = strlen( s )",
    "s && s = i",
    "s && s = lcl=>num( )",
    "s && s = CONV i( 1 )",
    "c = s && s OR c = strlen( s )",
    "i BETWEEN strlen( s ) AND lines( itab )",
  ]) {
    it(`ok, ${condition}`, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([]);
    });
  }

  it("ok, numeric function after WHEN", () => {
    expect(issuesOf("CASE s && s.\n  WHEN strlen( s ).\nENDCASE.")).to.deep.equal([]);
  });

  it("ok, a method with the name of a built-in function", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS strlen IMPORTING val TYPE string RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run IMPORTING s TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD strlen.
  ENDMETHOD.
  METHOD run.
    IF s && s = strlen( s ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(abap).map(i => i.getMessage())).to.deep.equal([]);
  });

});
