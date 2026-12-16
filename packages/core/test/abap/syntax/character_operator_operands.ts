import {expect} from "chai";
import {runProgram} from "./syntax";

const program = (body: string): string => `
REPORT zcompare_string.
TYPES: BEGIN OF ENUM color, red, green, END OF ENUM color.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS num RETURNING VALUE(r) TYPE i.
    CLASS-METHODS str RETURNING VALUE(r) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD num.
  ENDMETHOD.
  METHOD str.
  ENDMETHOD.
ENDCLASS.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA f TYPE f.
DATA x TYPE x LENGTH 4.
DATA u TYPE utclong.
DATA col TYPE color.
DATA ref TYPE REF TO i.
DATA: BEGIN OF chars, a TYPE c LENGTH 2, b TYPE n LENGTH 2, END OF chars.
DATA: BEGIN OF nested, a TYPE c LENGTH 2, BEGIN OF sub, d TYPE d, t TYPE t, END OF sub, END OF nested.
DATA: BEGIN OF mixed, a TYPE c LENGTH 2, b TYPE i, END OF mixed.
DATA: BEGIN OF deep, a TYPE string, END OF deep.
DATA: BEGIN OF nested_deep, a TYPE c LENGTH 2, BEGIN OF sub, s TYPE string, END OF sub, END OF nested_deep.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA stab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA int_header TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA: BEGIN OF char_header OCCURS 0, a TYPE c LENGTH 2, END OF char_header.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <numeric> TYPE numeric.
START-OF-SELECTION.
${body}`;

const issuesOf = (body: string) => runProgram(program(body)).map(i => i.getMessage());

const message = (operator: string) => `${operator} operands must be character-like (data type C, N, D, T, or STRING)`;

describe("syntax.ts, operands of the comparison operators for character-like data", () => {

  const errors: [string, string][] = [
    ["CO", "i CO c"],
    ["CO", "c CO i"],
    ["CA", "p CA c"],
    ["CN", "c CN f"],
    ["CP", "x CP c"],
    ["NA", "c NA x"],
    ["NS", "u NS c"],
    ["NP", "c NP u"],
    ["CS", "i CS c"],
    ["CO", "5 CO c"],
    ["CP", "c CP 5"],
    ["CO", "c CO sy-index"],
    ["CO", "itab CO c"],
    ["CO", "c CO itab"],
    ["CO", "int_header CO c"],
    ["CO", "c CO char_header[]"],
    ["CO", "col CO c"],
    ["CO", "ref CO c"],
    ["CP", "mixed CP c"],
    ["CO", "c CO mixed"],
    ["CS", "deep CS c"],
    ["CA", "c CA deep"],
    ["CO", "nested_deep CO c"],
    ["CO", "strlen( s ) CO c"],
    ["CP", "abs( c ) CP c"],
    ["CO", "( strlen( s ) ) CO c"],
    ["CO", "lcl=>num( ) CO c"],
    ["CO", "c CO lcl=>num( )"],
    ["CO", "CONV i( c ) CO c"],
    ["CO", "c CO CONV i( c )"],
    ["CO", "itab[ 1 ] CO c"],
    ["CO", "c CO itab[ 1 ]"],
    ["CO", "x BIT-AND x CO c"],
    ["CO", "utclong_current( ) CO c"],
    ["CO", "c CO utclong_current( )"],
    ["CO", "c CO strlen( s && s )"],
    ["CO", "c CO strlen( lcl=>str( ) )"],
    ["CS", "c CS find( val = s sub = 'a' )"],
    ["CO", "c CO count( val = s sub = 'a' )"],
    // a numeric function of a data object on the right
    ["CO", "u CO strlen( s )"],
    ["CO", "mixed CO strlen( s )"],
    ["CO", "deep CO strlen( s )"],
    ["CO", "itab CO strlen( s )"],
    ["CO", "int_header[] CO strlen( s )"],
    ["CO", "ref CO strlen( s )"],
    ["CO", "col CO strlen( s )"],
    ["CO", "i + 1 CO strlen( s )"],
    ["CO", "- i CO strlen( s )"],
    ["CO", "abs( i + 1 ) CO strlen( s )"],
    ["CO", "strlen( lcl=>str( ) ) CO strlen( s )"],
    ["CO", "find( val = s sub = 'a' ) CO strlen( s )"],
    ["CO", "x BIT-AND x CO strlen( s )"],
    ["CO", "utclong_current( ) CO strlen( s )"],
    ["CO", "s && s CO strlen( s )"],
    ["CO", "to_upper( s ) CO strlen( s )"],
    // a calculation on the right
    ["CO", "s CO strlen( lcl=>str( ) )"],
    ["CO", "'5' CO strlen( lcl=>str( ) )"],
    ["CO", "chars CO strlen( lcl=>str( ) )"],
    ["CO", "char_header CO strlen( lcl=>str( ) )"],
    ["CO", "lcl=>str( ) CO strlen( lcl=>str( ) )"],
    ["CO", "x CO strlen( lcl=>str( ) )"],
    ["CO", "u CO strlen( lcl=>str( ) )"],
    ["CO", "itab CO strlen( lcl=>str( ) )"],
    ["CO", "col CO strlen( lcl=>str( ) )"],
    ["CO", "strlen( lcl=>str( ) ) CO strlen( lcl=>str( ) )"],
    ["CO", "s && s CO strlen( lcl=>str( ) )"],
    ["CO", "c CO strlen( to_upper( s ) )"],
    ["CO", "i + 1 CO i + 1"],
    // a character-like expression on one side
    ["CO", "s && s CO itab"],
    ["CO", "s && s CO mixed"],
    ["CO", "s && s CO deep"],
    ["CO", "s && s CO ref"],
    ["CO", "s && s CO int_header[]"],
    ["CO", "s && s CO ( i )"],
    ["CO", "( s && s ) CO i"],
    ["CO", "s && s CO utclong_current( )"],
    ["CO", "strlen( s ) CO s && s"],
    ["CO", "( i ) CO s && s"],
    ["CO", "itab CO s && s"],
    ["CO", "mixed CO |a|"],
    ["CO", "ref CO |a|"],
    ["CO", "utclong_current( ) CO s && s"],
    ["CO", "lcl=>str( ) CO i"],
    ["CO", "stab[ 1 ] CO i"],
    ["CO", "CONV string( i ) CO i"],
    ["CO", "'a' & 'b' CO i"],
    ["CO", "i CO lcl=>str( )"],
    ["CO", "i CO CONV string( i )"],
    // neither
    ["CO", "i CO i"],
    ["CO", "i CO lcl=>num( )"],
    ["CO", "i CO CONV i( c )"],
    ["CO", "i CO x BIT-AND x"],
  ];
  for (const [operator, condition] of errors) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([message(operator)]);
    });
  }

  // reported by the check of arithmetic expressions
  const arithmetic: [string, string][] = [
    ["c", "c CO abs( i + 1 )"],
    ["c", "c CO i + 1"],
    ["s && s", "s && s CO i + 1"],
    ["s && s", "i + 1 CO s && s"],
  ];
  for (const [operand, condition] of arithmetic) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([
        `Arithmetic expression cannot be compared with non-numeric operand "${operand}", use "+ ${operand}"`]);
    });
  }

  const ok = [
    "c CO s",
    "chars CP c",
    "c CS chars",
    "nested CO c",
    "char_header CO c",
    "to_upper( s ) CA c",
    "s && c NS c",
    "|a{ i }| CP c",
    "CONV string( i ) CO c",
    "c+1(1) CN '1'",
    "'abc' NA `b`",
    "c CO space",
    "c CO sy-datum",
    "lcl=>str( ) CO c",
    "stab[ 1 ] CO c",
    "boolc( i = 1 ) CO c",
    "c CO xsdbool( i = 1 )",
    "c CO strlen( s )",
    "c CS strlen( s )",
    "s CP strlen( s )",
    "c CN xstrlen( x )",
    "c CA numofchar( s )",
    "c NA lines( itab )",
    "c NS abs( i )",
    "c NP sqrt( f )",
    "c CO abs( -1 )",
    "c CO ( strlen( s ) )",
    // a numeric function of a data object on the right
    "i CO strlen( s )",
    "f NA abs( i )",
    "x CP lines( itab )",
    "p CN strlen( s )",
    "5 CO strlen( s )",
    "( i ) CO strlen( s )",
    "strlen( s ) CO ( strlen( s ) )",
    "chars CO strlen( s )",
    "int_header CO strlen( s )",
    "char_header CO strlen( s )",
    "lcl=>num( ) CO strlen( s )",
    "itab[ 1 ] CO strlen( s )",
    "CONV i( c ) CO strlen( s )",
    "<any> CO strlen( s )",
    "<simple> CO strlen( s )",
    "<numeric> CO strlen( s )",
    // a calculation on the right
    "i CO strlen( lcl=>str( ) )",
    "f CO ( strlen( lcl=>str( ) ) )",
    "5 CP strlen( lcl=>str( ) )",
    "strlen( s ) CO strlen( lcl=>str( ) )",
    "lcl=>num( ) CO strlen( lcl=>str( ) )",
    "int_header CO strlen( lcl=>str( ) )",
    "<any> CO strlen( lcl=>str( ) )",
    "<simple> CO strlen( lcl=>str( ) )",
    "<numeric> CO strlen( lcl=>str( ) )",
    "i CO abs( lcl=>num( ) )",
    "i CO strlen( s && s )",
    "i CO strlen( to_upper( s ) )",
    "i CO find( val = s sub = 'a' )",
    "i CO ipow( base = i exp = 2 )",
    "i CO round( val = p dec = 1 )",
    "i CO i + 1",
    "i CO ( i + 1 )",
    // a character-like expression on one side
    "s && s CO i",
    "s && s CO 5",
    "s && s CO x",
    "s && s CO u",
    "s && s CO col",
    "s && s CO int_header",
    "s && s CO lcl=>num( )",
    "s && s CO CONV i( c )",
    "condense( s ) CO i",
    "to_upper( s ) CS f",
    "|a| CP i",
    "boolc( i = 1 ) CO i",
    "xsdbool( i = 1 ) CO i",
    "i CO s && s",
    "x CO s && s",
    "u CO s && s",
    "col CO |a|",
    "int_header CO |a|",
    "i NP |a{ i }|",
    "i CO to_upper( s )",
    "i CO boolc( i = 1 )",
    "lcl=>num( ) CO s && s",
  ];
  for (const condition of ok) {
    it("ok, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([]);
    });
  }

  const generic: [string, boolean][] = [
    ["simple", true],
    ["any", true],
    ["data", true],
    ["clike", true],
    ["csequence", true],
    ["c", true],
    ["n", true],
    ["numeric", false],
    ["xsequence", false],
    ["x", false],
    ["p", false],
    ["decfloat", false],
    ["ANY TABLE", false],
    ["REF TO object", false],
  ];
  for (const [type, valid] of generic) {
    for (const [operator, condition] of [["CS", "par CS 'a'"], ["CO", "'a' CO par"]]) {
      it(`${valid ? "ok" : "error"}, TYPE ${type}, ${condition}`, () => {
        const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING par TYPE ${type}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    IF ${condition}.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
        expect(runProgram(abap).map(i => i.getMessage())).to.deep.equal(valid ? [] : [message(operator)]);
      });
    }
  }

});
