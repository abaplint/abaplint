import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s,
             a TYPE c LENGTH 2,
             b TYPE i,
           END OF ty_s.
    TYPES ty_t TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
    CLASS-METHODS struct RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS tab RETURNING VALUE(r) TYPE ty_t.
    CLASS-METHODS import_struct IMPORTING p TYPE ty_s.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD struct.
  ENDMETHOD.
  METHOD tab.
  ENDMETHOD.
  METHOD import_struct.
  ENDMETHOD.
ENDCLASS.
TYPES ty_s TYPE lcl=>ty_s.
TYPES ty_t TYPE lcl=>ty_t.
TYPES: BEGIN OF ENUM ty_enum, e1, e2, END OF ENUM ty_enum.
TYPES: BEGIN OF ty_flat,
         a TYPE c LENGTH 2,
         z TYPE c LENGTH 3,
       END OF ty_flat.
DATA st TYPE ty_s.
DATA s2 TYPE ty_s.
DATA flat TYPE ty_flat.
DATA c2 TYPE c LENGTH 2.
DATA c3 TYPE c LENGTH 3.
DATA i TYPE i.
DATA ref TYPE REF TO ty_s.
DATA s TYPE ty_t.
DATA flats TYPE STANDARD TABLE OF ty_flat WITH EMPTY KEY.
DATA ws TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY a.
DATA c2s TYPE STANDARD TABLE OF ty_flat-a WITH EMPTY KEY.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA strs TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA dates TYPE STANDARD TABLE OF d WITH EMPTY KEY.
DATA times TYPE STANDARD TABLE OF t WITH EMPTY KEY.
DATA refs TYPE STANDARD TABLE OF REF TO ty_s WITH EMPTY KEY.
DATA enums TYPE STANDARD TABLE OF ty_enum WITH EMPTY KEY.
DATA tabs TYPE STANDARD TABLE OF ty_t WITH EMPTY KEY.
DATA voids TYPE STANDARD TABLE OF zvoided WITH EMPTY KEY.
DATA void TYPE zvoided.
DATA hd TYPE STANDARD TABLE OF ty_s WITH HEADER LINE.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <at> TYPE ANY TABLE.
FIELD-SYMBOLS <st> TYPE ty_s.

START-OF-SELECTION.
`;

const NOT_STRUCTURED = "is not a structure or an internal table";
const MIXED = "must be both structures or both internal tables";
const ROWS = "cannot be converted to the rows of";
const DISCARDING = "DISCARDING DUPLICATES is only possible with internal tables";

const errors: [string, string][] = [
  // elementary data objects and references
  ["c2 = CORRESPONDING #( st ).", NOT_STRUCTURED],
  ["st = CORRESPONDING #( c2 ).", `"c2" ` + NOT_STRUCTURED],
  ["s = CORRESPONDING #( c2 ).", `"c2" ` + NOT_STRUCTURED],
  ["c2 = CORRESPONDING #( c3 ).", `"c3" ` + NOT_STRUCTURED],
  ["st = CORRESPONDING #( 'a' ).", NOT_STRUCTURED],
  ["st = CORRESPONDING #( ref ).", `"ref" ` + NOT_STRUCTURED],
  ["ref = CORRESPONDING #( ref ).", NOT_STRUCTURED],
  ["<any> = CORRESPONDING #( i ).", NOT_STRUCTURED],
  ["c2 = CORRESPONDING #( st EXCEPT * ).", NOT_STRUCTURED],
  ["APPEND CORRESPONDING #( st ) TO c2s.", NOT_STRUCTURED],
  ["MOVE-CORRESPONDING c2 TO st.", `"c2" ` + NOT_STRUCTURED],
  ["MOVE-CORRESPONDING st TO c2.", `"c2" ` + NOT_STRUCTURED],
  ["MOVE-CORRESPONDING c2 TO c2.", `"c2" ` + NOT_STRUCTURED],
  ["MOVE-CORRESPONDING ref TO st.", `"ref" ` + NOT_STRUCTURED],
  ["MOVE-CORRESPONDING st-a TO st.", `"st-a" ` + NOT_STRUCTURED],

  // a structure and an internal table
  ["st = CORRESPONDING #( s ).", MIXED],
  ["s = CORRESPONDING #( st ).", MIXED],
  ["st = CORRESPONDING #( EXACT s ).", MIXED],
  ["st = CORRESPONDING #( DEEP s ).", MIXED],
  ["st = CORRESPONDING #( BASE ( st ) s ).", MIXED],
  ["s = CORRESPONDING #( s[ 1 ] ).", MIXED],
  ["st = CORRESPONDING #( lcl=>tab( ) ).", MIXED],
  ["s = CORRESPONDING #( lcl=>struct( ) ).", MIXED],
  ["lcl=>import_struct( CORRESPONDING #( s ) ).", MIXED],
  ["DATA(q) = CORRESPONDING ty_s( s ).", MIXED],
  ["APPEND CORRESPONDING #( s ) TO s.", MIXED],
  ["s = VALUE #( ( CORRESPONDING #( s ) ) ).", MIXED],
  ["ASSIGN st TO <st>.\n<st> = CORRESPONDING #( s ).", MIXED],
  ["st = CORRESPONDING #( hd[] ).", MIXED],
  ["s = CORRESPONDING #( hd ).", MIXED],
  ["<at> = CORRESPONDING #( st ).", MIXED],
  ["<simple> = CORRESPONDING #( s ).", MIXED],
  ["MOVE-CORRESPONDING st TO s.", MIXED],
  ["MOVE-CORRESPONDING s TO st.", MIXED],
  ["MOVE-CORRESPONDING s TO st EXPANDING NESTED TABLES.", MIXED],
  ["MOVE-CORRESPONDING s[ 1 ] TO s.", MIXED],
  ["MOVE-CORRESPONDING hd TO s.", MIXED],

  // rows which cannot be converted
  ["s = CORRESPONDING #( ints ).", ROWS],
  ["s = CORRESPONDING #( refs ).", ROWS],
  ["strs = CORRESPONDING #( s ).", ROWS],
  ["ints = CORRESPONDING #( refs ).", ROWS],
  ["dates = CORRESPONDING #( refs ).", ROWS],
  ["dates = CORRESPONDING #( tabs ).", ROWS],
  ["dates = CORRESPONDING #( times ).", ROWS],
  ["enums = CORRESPONDING #( c2s ).", ROWS],
  ["ints = CORRESPONDING #( enums ).", ROWS],
  ["tabs = CORRESPONDING #( s ).", ROWS],
  ["s = CORRESPONDING #( BASE ( s ) ints ).", ROWS],
  ["s = CORRESPONDING #( EXACT ints ).", ROWS],
  ["ints = CORRESPONDING #( s DISCARDING DUPLICATES ).", ROWS],
  ["ints = CORRESPONDING #( s FROM ws USING a = a ).", ROWS],
  ["ints = CORRESPONDING #( s FROM ws USING a = a MAPPING a = a ).", ROWS],
  ["MOVE-CORRESPONDING ints TO s.", ROWS],
  ["MOVE-CORRESPONDING refs TO ints.", ROWS],
  ["MOVE-CORRESPONDING ints TO s KEEPING TARGET LINES.", ROWS],

  // DISCARDING DUPLICATES
  ["st = CORRESPONDING #( s2 DISCARDING DUPLICATES ).", DISCARDING],
  ["st = CORRESPONDING #( EXACT s2 DISCARDING DUPLICATES ).", DISCARDING],
  ["st = CORRESPONDING #( s2 DISCARDING DUPLICATES MAPPING a = a ).", DISCARDING],
  ["st = CORRESPONDING #( s2 DISCARDING DUPLICATES EXCEPT a ).", DISCARDING],
  ["<any> = CORRESPONDING #( st DISCARDING DUPLICATES ).", DISCARDING],
  ["hd = CORRESPONDING #( hd DISCARDING DUPLICATES ).", DISCARDING],
];

const valid = [
  "st = CORRESPONDING #( flat ).",
  "st = CORRESPONDING #( hd ).",
  "hd = CORRESPONDING #( st ).",
  "hd[] = CORRESPONDING #( s ).",
  "st = CORRESPONDING #( s[ 1 ] ).",
  "st = CORRESPONDING #( ref->* ).",
  "st = CORRESPONDING #( sy ).",
  "st = CORRESPONDING #( lcl=>struct( ) ).",
  "s = CORRESPONDING #( lcl=>tab( ) ).",
  "s = CORRESPONDING #( flats ).",
  "s = VALUE #( FOR f IN flats ( CORRESPONDING #( f ) ) ).",
  "APPEND CORRESPONDING #( flat ) TO s.",
  "MOVE-CORRESPONDING flat TO st.",
  "MOVE-CORRESPONDING flats TO s EXPANDING NESTED TABLES KEEPING TARGET LINES.",
  "MOVE-CORRESPONDING hd TO st.",

  // elementary rows are assigned as a whole
  "c2s = CORRESPONDING #( s ).",
  "s = CORRESPONDING #( c2s ).",
  "strs = CORRESPONDING #( c2s ).",
  "strs = CORRESPONDING #( flats ).",
  "strs = CORRESPONDING #( enums ).",
  "ints = CORRESPONDING #( strs ).",
  "refs = CORRESPONDING #( refs ).",
  "tabs = CORRESPONDING #( tabs ).",
  "enums = CORRESPONDING #( enums ).",
  "c2s = CORRESPONDING #( s FROM ws USING a = a ).",
  "MOVE-CORRESPONDING c2s TO s.",

  // generic and void types
  "st = CORRESPONDING #( <any> ).",
  "s = CORRESPONDING #( <any> ).",
  "<any> = CORRESPONDING #( s ).",
  "s = CORRESPONDING #( <at> ).",
  "<at> = CORRESPONDING #( ints ).",
  "st = CORRESPONDING #( <simple> ).",
  "<clike> = CORRESPONDING #( flat ).",
  "st = CORRESPONDING #( void ).",
  "s = CORRESPONDING #( void ).",
  "ints = CORRESPONDING #( voids ).",
  "voids = CORRESPONDING #( s ).",
  "MOVE-CORRESPONDING void TO s.",
  "MOVE-CORRESPONDING st TO void.",
  "MOVE-CORRESPONDING <any> TO <any>.",

  // the same elementary data object
  "c2 = CORRESPONDING #( c2 ).",

  // a mapping rule and EXCEPT
  "st = CORRESPONDING #( s MAPPING a = a ).",
  "st = CORRESPONDING #( s EXCEPT * ).",
  "s = CORRESPONDING #( st EXCEPT a ).",
  "s = CORRESPONDING #( ints MAPPING a = table_line ).",
  "s = CORRESPONDING #( ints EXCEPT a ).",
  "st = CORRESPONDING #( c2 EXCEPT * ).",

  // DISCARDING DUPLICATES
  "s = CORRESPONDING #( flats DISCARDING DUPLICATES ).",
  "hd[] = CORRESPONDING #( hd[] DISCARDING DUPLICATES ).",
  "<any> = CORRESPONDING #( s DISCARDING DUPLICATES ).",
  "st = CORRESPONDING #( <clike> DISCARDING DUPLICATES ).",
  "st = CORRESPONDING #( DEEP s2 DISCARDING DUPLICATES ).",
];

describe("syntax, operands of CORRESPONDING and MOVE-CORRESPONDING", () => {
  for (const [code, expected] of errors) {
    it("error: " + code, () => {
      const issues = runProgram(definitions + code);
      expect(issues.length).to.equal(1);
      expect(issues[0]?.getMessage()).to.contain(expected);
    });
  }

  for (const code of valid) {
    it("valid: " + code, () => {
      const issues = runProgram(definitions + code);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }
});
