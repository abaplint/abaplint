import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

const DECLARATIONS = `REPORT zfoo.
TYPES: ty_c1 TYPE c LENGTH 1, ty_c4 TYPE c LENGTH 4, ty_x1 TYPE x LENGTH 1, ty_x2 TYPE x LENGTH 2, ty_n4 TYPE n LENGTH 4.
TYPES ty_p2 TYPE p LENGTH 5 DECIMALS 2.
TYPES: BEGIN OF ty_s, c TYPE c LENGTH 1, i8 TYPE int8, n4 TYPE ty_n4, x1 TYPE ty_x1, f TYPE f, END OF ty_s.
TYPES ty_strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES: BEGIN OF ty_deep, a TYPE string, c TYPE ty_c4, n TYPE ty_n4, d TYPE d, i TYPE i, x TYPE xstring, t TYPE ty_strings, END OF ty_deep.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA at TYPE ty_c1.
    CLASS-DATA gc TYPE ty_c1.
    CLASS-METHODS c RETURNING VALUE(r) TYPE ty_c1.
    CLASS-METHODS rc RETURNING VALUE(r) TYPE REF TO ty_c1.
    CLASS-METHODS s RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS rs RETURNING VALUE(r) TYPE REF TO ty_s.
    CLASS-METHODS o RETURNING VALUE(r) TYPE REF TO lcl.
    CLASS-METHODS i8 RETURNING VALUE(r) TYPE int8.
    CLASS-METHODS n4 RETURNING VALUE(r) TYPE ty_n4.
    CLASS-METHODS x1 RETURNING VALUE(r) TYPE ty_x1.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c.
  ENDMETHOD.
  METHOD rc.
  ENDMETHOD.
  METHOD s.
  ENDMETHOD.
  METHOD rs.
  ENDMETHOD.
  METHOD o.
  ENDMETHOD.
  METHOD i8.
  ENDMETHOD.
  METHOD n4.
  ENDMETHOD.
  METHOD x1.
  ENDMETHOD.
ENDCLASS.
DATA: i TYPE i, i8 TYPE int8, n4 TYPE ty_n4, x1 TYPE ty_x1, f TYPE f, c1 TYPE ty_c1, str TYPE string, s TYPE ty_s.
DATA: rc TYPE REF TO ty_c1, rs TYPE REF TO ty_s, o TYPE REF TO lcl, void TYPE cl_void=>ty.
CONSTANTS co TYPE c LENGTH 1 VALUE 'A'.
FIELD-SYMBOLS: <c> TYPE ty_c1, <any> TYPE any, <clike> TYPE clike, <csequence> TYPE csequence.
DATA tc TYPE STANDARD TABLE OF ty_c1 WITH EMPTY KEY.
DATA ts TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA trc TYPE STANDARD TABLE OF REF TO ty_c1 WITH EMPTY KEY.
DATA trs TYPE STANDARD TABLE OF REF TO ty_s WITH EMPTY KEY.
DATA ti8 TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA tn4 TYPE STANDARD TABLE OF ty_n4 WITH EMPTY KEY.
DATA strings TYPE ty_strings.
DATA hstrings TYPE HASHED TABLE OF string WITH UNIQUE KEY table_line.
DATA c4_standard TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
DATA c4_sorted TYPE SORTED TABLE OF ty_c4 WITH UNIQUE KEY table_line.
DATA c4_hashed TYPE HASHED TABLE OF ty_c4 WITH UNIQUE KEY table_line.
DATA x2_sorted TYPE SORTED TABLE OF ty_x2 WITH UNIQUE KEY table_line.
DATA integers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA packed TYPE STANDARD TABLE OF ty_p2 WITH EMPTY KEY.
DATA floats TYPE STANDARD TABLE OF f WITH EMPTY KEY.
DATA xstrings TYPE STANDARD TABLE OF xstring WITH EMPTY KEY.
DATA numcs TYPE STANDARD TABLE OF ty_n4 WITH EMPTY KEY.
DATA dates TYPE STANDARD TABLE OF d WITH EMPTY KEY.
DATA voids TYPE STANDARD TABLE OF cl_void=>ty WITH EMPTY KEY.
DATA nested TYPE STANDARD TABLE OF ty_strings WITH EMPTY KEY.
DATA deep TYPE ty_deep.
DATA deeps TYPE STANDARD TABLE OF ty_deep WITH EMPTY KEY.
START-OF-SELECTION.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

/** the messages of each statement, all of them are in one program */
function run(statements: readonly string[]): string[][] {
  const ret: string[][] = statements.map(() => []);
  const file = new MemoryFile("zfoo.prog.abap", DECLARATIONS + statements.join("\n"));
  for (const issue of new Registry().addFile(file).parse().findIssues()) {
    if (["parser_error", "check_syntax", "unknown_types"].includes(issue.getKey())) {
      const index = issue.getStart().getRow() - FIRST_ROW;
      expect(index).to.be.greaterThan(-1, issue.getMessage());
      ret[index].push(issue.getMessage());
    }
  }
  return ret;
}

function expectOk(statements: readonly string[]) {
  const failing = run(statements).map((m, i) => m.length > 0 ? `${statements[i]} ${m.join()}` : "").filter(m => m !== "");
  expect(failing.join("\n")).to.equal("");
}

function expectError(statements: readonly string[], message: string) {
  const failing = run(statements).map((m, i) => m.length === 1 && m[0].includes(message) ? "" : `${statements[i]} ${m.join()}`)
    .filter(m => m !== "");
  expect(failing.join("\n")).to.equal("");
}

// the type of all of these is c LENGTH 1
const characterObjects = ["c1", "co", "<c>", "s-c", "s-c+0(1)", "rc->*", "rs->c", "o->at", "lcl=>gc", "abap_true", "sy-msgty"];
const characterResults = [
  "xsdbool( i = 1 )",
  "lcl=>c( )", "lcl=>rc( )->*", "lcl=>s( )-c", "lcl=>rs( )->c", "lcl=>o( )->at",
  "tc[ 1 ]", "ts[ 1 ]-c", "ts[ 1 ]-c+0(1)", "trc[ 1 ]->*", "trs[ 1 ]->c",
  "NEW lcl( )->at", "CAST lcl( o )->at", "CAST ty_s( rs )->c",
  "COND ty_c1( WHEN i = 1 THEN c1 )", "COND #( WHEN i = 1 THEN xsdbool( i = 1 ) )", "SWITCH ty_c1( i WHEN 1 THEN c1 )",
  "REDUCE ty_c1( INIT z = c1 FOR w = 1 UNTIL w > 3 NEXT z = c1 )",
  "VALUE ty_c1( )", "VALUE ty_c1( tc[ 1 ] OPTIONAL )", "VALUE #( tc[ 1 ] OPTIONAL )",
  "VALUE #( tc[ 1 ] DEFAULT c1 )", "VALUE #( tc[ 1 ] DEFAULT xsdbool( i = 1 ) )",
  "EXACT ty_c1( c1 )", "CONV ty_c1( c1 )",
];
const characterFunctions = ["boolc( i = 1 )", "c1 && c1", "xsdbool( i = 1 ) && c1", "|a|", "condense( c1 )", "substring( val = c1 len = 1 )"];

const rows = (table: string, operands: readonly string[]) => operands.map(o => `${table} = VALUE #( ( ${o} ) ).`);

describe("syntax.ts, the result of an expression or a function as a row in VALUE and NEW", () => {
  for (const table of ["strings", "hstrings", "xstrings", "c4_standard", "c4_sorted", "c4_hashed", "integers", "packed", "numcs", "dates"]) {
    it("ok, a character-like result is converted, " + table, () => {
      expectOk(rows(table, [...characterResults, ...characterFunctions]));
    });
  }

  it("error, a data object of type c for a string", () => {
    const literals = ["'a'", "'abcd'", "'a' & 'b'", "'abc'(001)", "space"];
    for (const table of ["strings", "hstrings"]) {
      expectError(rows(table, [...characterObjects, ...literals]), "CharacterType not compatible with StringType");
    }
    expectError(rows("xstrings", [...characterObjects, ...literals]), "CharacterType not compatible with XStringType");
  });

  it("error, a data object of type c with another length, for a key", () => {
    for (const table of ["c4_sorted", "c4_hashed"]) {
      expectError(rows(table, characterObjects), "source type c LENGTH 1 not compatible with row type c LENGTH 4");
    }
  });

  it("ok, a data object of type c with another length, without a key", () => {
    expectOk(rows("c4_standard", characterObjects));
  });

  it("numeric types", () => {
    expectOk(rows("integers", ["ts[ 1 ]-i8", "ti8[ 1 ]", "lcl=>s( )-i8", "lcl=>rs( )->i8", "lcl=>i8( )", "CONV int8( i )", "i + i8",
      "ts[ 1 ]-n4", "tn4[ 1 ]", "lcl=>s( )-n4", "lcl=>n4( )", "ts[ 1 ]-f", "lines( tc )", "strlen( c1 )", "i", "1"]));
    expectOk(rows("floats", ["ti8[ 1 ]", "ts[ 1 ]-i8", "lcl=>i8( )", "i + 1", "f"]));
    expectError(rows("integers", ["i8", "s-i8", "rs->i8"]), "source type int8 not compatible with row type i");
    expectError(rows("integers", ["n4", "s-n4", "rs->n4"]), "source type n not compatible with row type i");
    expectError(rows("integers", ["f", "s-f"]), "source type f not compatible with row type i");
  });

  it("byte-like types", () => {
    expectOk(rows("x2_sorted", ["ts[ 1 ]-x1", "lcl=>s( )-x1", "lcl=>x1( )", "CONV ty_x1( x1 )", "xsdbool( i = 1 )"]));
    expectOk(rows("xstrings", ["ts[ 1 ]-x1", "boolx( bool = i = 1 bit = 1 )", "bit-set( 1 )"]));
    expectError(rows("x2_sorted", ["x1", "s-x1"]), "source type x LENGTH 1 not compatible with row type x LENGTH 2");
  });

  it("ok, around the row", () => {
    expectOk([
      "strings = VALUE #( ( xsdbool( i = 1 ) ) ( `b` ) ( xsdbool( i = 2 ) ) ).",
      "strings = VALUE #( FOR w IN tc ( xsdbool( w = c1 ) ) ).",
      "strings = VALUE #( LET z = c1 IN ( xsdbool( z = c1 ) ) ).",
      "strings = VALUE #( BASE strings ( LINES OF strings ) ( xsdbool( i = 1 ) ) ).",
      "strings = VALUE ty_strings( ( xsdbool( i = 1 ) ) ).",
      "DATA(new1) = NEW ty_strings( ( xsdbool( i = 1 ) ) ).",
      "DATA(new2) = NEW ty_strings( ( xsdbool( i = 1 ) ) ( tc[ 1 ] ) ).",
      "DATA(new3) = NEW ty_strings( ( tc[ 1 ] ) ).",
      "nested = VALUE #( ( VALUE #( ( xsdbool( i = 1 ) ) ) ) ).",
      "deep = VALUE #( t = VALUE #( ( xsdbool( i = 1 ) ) ) a = xsdbool( i = 1 ) ).",
    ]);
  });

  it("error, around the row", () => {
    expectError([
      "strings = VALUE #( ( xsdbool( i = 1 ) ) ( c1 ) ).",
      "strings = VALUE #( FOR w IN tc ( w ) ).",
      "strings = VALUE #( FOR <w> IN tc ( <w> ) ).",
      "strings = VALUE #( LET z = c1 IN ( z ) ).",
      "DATA(new1) = NEW ty_strings( ( c1 ) ).",
      "DATA(new2) = NEW ty_strings( ( `a` ) ( c1 ) ).",
      "nested = VALUE #( ( VALUE #( ( c1 ) ) ) ).",
      "deep = VALUE #( t = VALUE #( ( c1 ) ) ).",
    ], "CharacterType not compatible with StringType");
    expectError(["integers = VALUE #( FOR w IN tn4 ( w ) )."], "source type n not compatible with row type i");
  });

  it("error, a row in parentheses", () => {
    expectError(rows("strings", ["( xsdbool( i = 1 ) )", "( c1 )", "( tc[ 1 ] )"]), "Parentheses are only allowed around a calculation");
  });

  it("ok, components are converted, also from a field", () => {
    expectOk(["xsdbool( i = 1 )", "c1", "tc[ 1 ]"].flatMap(o => [
      `deep = VALUE #( a = ${o} c = ${o} n = ${o} d = ${o} i = ${o} x = ${o} ).`,
      `deeps = VALUE #( ( a = ${o} ) ( c = ${o} ) ).`,
      `deeps = VALUE #( a = ${o} ( ) ).`,
    ]));
  });

  it("ok, void and generic types", () => {
    expectOk([
      ...rows("strings", ["void", "void-a", "<any>", "<clike>", "<csequence>", "cl_void=>get( )"]),
      ...rows("c4_sorted", ["void", "<any>", "cl_void=>get( )"]),
      ...rows("voids", ["void", "c1", "xsdbool( i = 1 )"]),
    ]);
  });
});
