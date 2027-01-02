import {expect} from "chai";
import {Release} from "../../../src/version";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_r TYPE RANGE OF ty_row-k.
TYPES ty_line TYPE LINE OF ty_r.
TYPES ty_sorted TYPE SORTED TABLE OF ty_line WITH NON-UNIQUE KEY sign.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING p TYPE ty_r RETURNING VALUE(v) TYPE ty_r.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    v = p.
  ENDMETHOD.
ENDCLASS.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA u LIKE t.
DATA w TYPE ty_row.
DATA member TYPE ty_row.
DATA x TYPE i.
DATA r TYPE ty_r.
DATA rs TYPE ty_sorted.
DATA rr TYPE STANDARD TABLE OF ty_r WITH EMPTY KEY.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code, [], Release.v816).map(i => i.getMessage());
}

const message = (keyword: string) => `No type can be derived for ${keyword} #( ) as the operand of IN`;

const loop = (operand: string) => `LOOP AT t INTO w WHERE k IN ${operand}.\nENDLOOP.`;

const statements: {[name: string]: (operand: string) => string} = {
  "LOOP": loop,
  "LOOP, NOT IN": o => `LOOP AT t INTO w WHERE k NOT IN ${o}.\nENDLOOP.`,
  "LOOP, nested condition": o => `LOOP AT t INTO w WHERE n = 1 AND ( NOT k IN ${o} OR n = 2 ).\nENDLOOP.`,
  "LOOP AT GROUP": o => `LOOP AT t INTO w GROUP BY w-n.\n  LOOP AT GROUP w INTO member WHERE k IN ${o}.\n  ENDLOOP.\nENDLOOP.`,
  "READ TABLE": o => `READ TABLE t INTO w WHERE k IN ${o}.`,
  "DELETE": o => `DELETE t WHERE k IN ${o}.`,
  "MODIFY": o => `MODIFY t FROM w TRANSPORTING n WHERE k IN ${o}.`,
  "FOR": o => `u = VALUE #( FOR f IN t WHERE ( k IN ${o} ) ( f ) ).`,
};

describe("syntax.ts, # behind IN in the WHERE condition of an internal table", () => {
  for (const name of Object.keys(statements)) {
    it(`error, VALUE #( ), ${name}`, () => {
      expect(messages(statements[name]("VALUE #( )"))).to.deep.equal([message("VALUE")]);
    });

    it(`ok, ${name}`, () => {
      for (const operand of ["r", "VALUE ty_r( )", "COND #( WHEN x = 0 THEN r )"]) {
        expect(messages(statements[name](operand)), operand).to.deep.equal([]);
      }
    });
  }

  const invalid: [string, string][] = [
    ["VALUE", "VALUE #( ( sign = 'I' option = 'EQ' low = 'A' ) )"],
    ["VALUE", "VALUE #( ( LINES OF r ) )"],
    ["VALUE", "VALUE #( FOR g IN r ( g ) )"],
    ["VALUE", "VALUE #( LET q = 1 IN BASE r ( LINES OF r ) )"],
    ["VALUE", "VALUE #( BASE CONV #( r ) ( LINES OF r ) )"],
    ["CONV", "CONV #( r )"],
    ["CORRESPONDING", "CORRESPONDING #( r )"],
    ["REDUCE", "REDUCE #( INIT a TYPE ty_r FOR j = 1 UNTIL j > 2 NEXT a = r )"],
    ["COND", "COND #( WHEN x = 0 THEN VALUE #( ) ELSE r )"],
    ["COND", "COND #( WHEN x = 0 THEN LET q = 1 IN VALUE #( ) )"],
    ["COND", "COND #( WHEN x = 0 THEN EXACT #( r ) )"],
    ["COND", "COND #( WHEN x = 0 THEN COND #( WHEN x = 1 THEN r ) )"],
    ["COND", "COND #( WHEN x = 0 THEN THROW cx_sy_zerodivide( ) ELSE r )"],
    ["SWITCH", "SWITCH #( x WHEN 0 THEN CONV #( r ) ELSE r )"],
    ["EXACT", "EXACT #( VALUE #( ) )"],
    ["EXACT", "EXACT #( CORRESPONDING #( r ) )"],
    ["EXACT", "EXACT #( COND #( WHEN x = 0 THEN r ) )"],
    ["EXACT", "EXACT #( SWITCH #( x WHEN 0 THEN r ) )"],
    ["EXACT", "EXACT #( CONV #( VALUE ty_r( ) ) )"],
    ["EXACT", "EXACT #( CONV #( rr[ 1 ] ) )"],
    ["FILTER", "FILTER #( EXACT #( rs ) WHERE sign = 'I' )"],
  ];
  for (const [keyword, operand] of invalid) {
    it(`error, ${operand}`, () => {
      expect(messages(loop(operand))).to.include(message(keyword));
    });
  }

  const valid = [
    "VALUE #( BASE r ( sign = 'I' ) )",
    "VALUE #( BASE lcl=>m( r ) ( LINES OF r ) )",
    "VALUE #( rr[ 1 ] )",
    "VALUE #( rr[ 1 ] OPTIONAL )",
    "VALUE #( rr[ 1 ] DEFAULT VALUE #( ) )",
    "CONV ty_r( r )",
    "CORRESPONDING ty_r( r )",
    "REDUCE ty_r( INIT a = r FOR j = 1 UNTIL j > 2 NEXT a = r )",
    "COND #( WHEN x = 0 THEN r ELSE VALUE #( ) )",
    "COND #( WHEN x = 0 THEN VALUE ty_r( ) )",
    "COND #( WHEN x = 0 THEN LET q = 1 IN r )",
    "COND ty_r( WHEN x = 0 THEN VALUE #( ) )",
    "SWITCH #( x WHEN 0 THEN r ELSE VALUE #( ) )",
    "EXACT #( r )",
    "EXACT #( CONV #( r ) )",
    "EXACT #( EXACT #( r ) )",
    "EXACT #( VALUE #( BASE r ( sign = 'I' ) ) )",
    "EXACT #( LET q = 1 IN r )",
    "FILTER #( rs WHERE sign = 'I' )",
    "lcl=>m( VALUE #( ) )",
    "lcl=>m( COND #( WHEN x = 0 THEN VALUE #( ) ) )",
    "rr[ 1 ]",
  ];
  for (const operand of valid) {
    it(`ok, ${operand}`, () => {
      expect(messages(loop(operand))).to.deep.equal([]);
    });
  }

  it("# compared with = still takes the type of the component", () => {
    expect(messages("LOOP AT t INTO w WHERE k = CONV #( x ).\nENDLOOP.")).to.deep.equal([]);
  });
});
