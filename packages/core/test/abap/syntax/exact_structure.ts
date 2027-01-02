import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ty_c, a TYPE c LENGTH 2, b TYPE c LENGTH 3, END OF ty_c.
TYPES: BEGIN OF ty_s, f TYPE i, x TYPE x LENGTH 2, END OF ty_s.
TYPES: BEGIN OF ty_n, k TYPE ty_c, END OF ty_n.
TYPES: BEGIN OF ty_first, y TYPE c LENGTH 2, END OF ty_first.
TYPES: BEGIN OF ty_last, z TYPE c LENGTH 3, END OF ty_last.
TYPES BEGIN OF ty_g1.
INCLUDE TYPE ty_first AS g.
TYPES b TYPE c LENGTH 3.
TYPES END OF ty_g1.
TYPES BEGIN OF ty_g2.
TYPES a TYPE c LENGTH 2.
INCLUDE TYPE ty_last AS g.
TYPES END OF ty_g2.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(r) TYPE ty_c.
    CLASS-METHODS str IMPORTING p TYPE string.
    CLASS-METHODS struct IMPORTING p TYPE ty_c.
    CLASS-METHODS clike IMPORTING p TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD str.
  ENDMETHOD.
  METHOD struct.
  ENDMETHOD.
  METHOD clike.
  ENDMETHOD.
ENDCLASS.
DATA cs TYPE ty_c.
DATA: BEGIN OF other, x TYPE c LENGTH 2, y TYPE c LENGTH 3, END OF other.
DATA: BEGIN OF longer, a TYPE c LENGTH 2, b TYPE c LENGTH 4, END OF longer.
DATA: BEGIN OF single, a TYPE c LENGTH 5, END OF single.
DATA: BEGIN OF deep, s TYPE string, END OF deep.
DATA: BEGIN OF deep2, t TYPE string, END OF deep2.
DATA: BEGIN OF tabs, t TYPE STANDARD TABLE OF i WITH DEFAULT KEY, END OF tabs.
DATA: BEGIN OF tabs2, t TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line, END OF tabs2.
DATA: BEGIN OF tabs8, t TYPE STANDARD TABLE OF int8 WITH DEFAULT KEY, END OF tabs8.
DATA: BEGIN OF dref, r TYPE REF TO i, END OF dref.
DATA: BEGIN OF gref, r TYPE REF TO data, END OF gref.
DATA: BEGIN OF oref, r TYPE REF TO object, END OF oref.
DATA: BEGIN OF voids, a TYPE zvoid, b TYPE c LENGTH 4, END OF voids.
DATA void TYPE zvoid.
DATA s TYPE ty_s.
DATA nst TYPE ty_n.
DATA g1 TYPE ty_g1.
DATA g2 TYPE ty_g2.
DATA len TYPE i.
DATA i TYPE i.
DATA p TYPE p LENGTH 5.
DATA d TYPE d.
DATA n5 TYPE n LENGTH 5.
DATA u TYPE utclong.
DATA c5 TYPE c LENGTH 5.
DATA c10 TYPE c LENGTH 10.
DATA x2 TYPE x LENGTH 2.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA tab TYPE STANDARD TABLE OF ty_c WITH DEFAULT KEY.
DATA ht TYPE STANDARD TABLE OF ty_c WITH HEADER LINE.
DATA sref TYPE REF TO ty_c.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <cseq> TYPE csequence.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <num> TYPE numeric.
FIELD-SYMBOLS <cs> TYPE ty_c.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code, ["ZVOID"]).map(i => i.getMessage());
}

/** the pairs as "EXACT #( )" and as MOVE EXACT */
function both(pairs: [string, string][]): string[] {
  return pairs.flatMap(([source, target]) => [`${target} = EXACT #( ${source} ).`, `MOVE EXACT ${source} TO ${target}.`]);
}

function errors(snippets: string[]) {
  for (const code of snippets) {
    it(`error, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain("cannot be converted losslessly");
    });
  }
}

function valid(snippets: string[]) {
  for (const code of snippets) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }
}

describe("syntax.ts, EXACT, a structure and another type", () => {
  errors(both([
    ["cs", "c10"], ["cs", "c5"], ["cs", "str"], ["cs", "i"], ["cs", "p"], ["cs", "d"], ["cs", "n5"], ["cs", "x2"],
    ["cs", "xstr"], ["cs", "u"], ["cs", "<c>"], ["cs", "<cseq>"], ["cs", "<num>"], ["cs", "c10(5)"], ["cs", "cs(3)"],
    ["<cs>", "c10"], ["ht", "c10"], ["sref->*", "c10"], ["cs", "cs-a"], ["nst-k", "c10"], ["single", "c5"], ["voids", "c10"],
    ["c10", "cs"], ["c5", "cs"], ["str", "cs"], ["i", "cs"], ["p", "cs"], ["d", "cs"], ["n5", "cs"], ["x2", "cs"],
    ["xstr", "cs"], ["u", "cs"], ["<c>", "cs"], ["<cseq>", "cs"], ["<num>", "cs"], ["c10(6)", "cs"], ["cs(3)", "cs"],
    ["cs+1(4)", "cs"], ["str", "s"], ["str", "deep"], ["i", "s"], ["c10", "ht"], ["c5", "single"],
    ["'abc'", "cs"], ["5", "cs"], ["'abc'(001)", "cs"], ["sy-uname", "cs"], ["str(len)", "cs"],
    ["<simple>", "deep"], ["c10(5)", "cs"], ["c10", "cs(5)"], ["cs(5)", "c10"], ["cs(3)", "d"], ["<clike>", "deep"], ["deep", "<simple>"], ["deep", "<clike>"],
  ]));

  errors([
    "cs = EXACT #( |a| ).",
    "cs = EXACT #( str && str ).",
    "cs = EXACT #( to_upper( str ) ).",
    "cs = EXACT #( CONV string( 'a' ) ).",
    "cs = EXACT #( x2 BIT-AND x2 ).",
    "cs = EXACT ty_c( str ).",
    "DATA(v) = EXACT ty_c( c10 ).",
    "c10 = EXACT string( cs ).",
    "c10 = EXACT #( lcl=>get( ) ).",
    "c10 = EXACT #( tab[ 1 ] ).",
    "c10 = EXACT #( VALUE ty_c( ) ).",
    "c10 = EXACT #( LET z = 1 IN cs ).",
    "lcl=>str( EXACT #( cs ) ).",
    "lcl=>struct( EXACT #( c10 ) ).",
    "APPEND EXACT #( c10 ) TO tab.",
  ]);

  valid(both([
    ["cs", "<any>"], ["cs", "<data>"], ["cs", "<simple>"], ["cs", "<clike>"], ["s", "<any>"], ["deep", "<any>"],
    ["<any>", "cs"], ["<data>", "s"], ["<simple>", "cs"], ["<clike>", "cs"], ["<any>", "deep"],
    ["cs(3)", "c10"], ["c10", "cs(3)"], ["cs+3", "c10"], ["cs-a", "c10"],
    ["void", "cs"], ["cs", "void"],
    ["cs(5)", "cs"], ["cs", "cs(5)"], ["cs", "cs+0(5)"], ["cs+0(*)", "cs"], ["cs", "cs+0(*)"],
    ["cs(len)", "cs"], ["c10(len)", "cs"], ["cs", "c10(len)"], ["cs", "cs(len)"], ["c10+len", "cs"],
    ["n5(len)", "cs"], ["cs(len)", "i"],
  ]));
});

describe("syntax.ts, EXACT, a structure and another structure", () => {
  errors(both([
    ["cs", "s"], ["s", "cs"], ["cs", "longer"], ["longer", "cs"], ["cs", "single"], ["single", "cs"], ["voids", "cs"],
    ["cs", "nst"], ["nst", "cs"], ["cs", "deep"], ["deep", "cs"], ["ht", "s"], ["cs", "sy"],
    ["tabs", "tabs8"], ["tabs8", "tabs"], ["deep", "tabs"], ["tabs", "deep"], ["deep", "dref"], ["dref", "deep"],
    ["dref", "oref"], ["oref", "dref"], ["dref", "tabs"], ["nst", "tabs"],
  ]));

  errors([
    "cs = EXACT #( CONV ty_s( s ) ).",
    "cs = EXACT ty_c( s ).",
  ]);

  valid(both([
    ["cs", "cs"], ["cs", "<cs>"], ["cs", "other"], ["other", "cs"], ["cs", "nst-k"], ["cs", "ht"], ["ht", "cs"],
    ["sref->*", "cs"], ["deep", "deep2"], ["tabs", "tabs2"], ["g1", "g2"], ["g2", "g1"], ["g1", "cs"], ["cs", "g2"],
    ["dref", "gref"], ["voids", "longer"], ["longer", "voids"],
  ]));

  valid([
    "cs = EXACT ty_c( other ).",
    "cs = EXACT #( lcl=>get( ) ).",
    "cs = EXACT #( tab[ 1 ] ).",
    "cs = EXACT #( VALUE ty_c( ) ).",
    "DATA(v) = EXACT #( cs ).",
    "lcl=>struct( EXACT #( other ) ).",
    "lcl=>clike( EXACT #( cs ) ).",
    "APPEND EXACT #( cs ) TO tab.",
    "tab = VALUE #( ( EXACT #( other ) ) ).",
  ]);
});

describe("syntax.ts, EXACT, a calculation into a structure", () => {
  valid([
    "cs = EXACT #( i + 1 ).",
    "cs = EXACT #( - i ).",
    "cs = EXACT #( abs( i ) ).",
    "COMPUTE EXACT cs = i.",
  ]);
});
