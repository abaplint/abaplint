import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 2,
         b TYPE i,
       END OF ty_s.
TYPES tt_c2 TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
TYPES tt_s TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA t TYPE tt_c2.
DATA hd TYPE STANDARD TABLE OF ty_c2 WITH DEFAULT KEY WITH HEADER LINE.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA strs TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA refs TYPE STANDARD TABLE OF REF TO ty_s WITH EMPTY KEY.
DATA objs TYPE STANDARD TABLE OF REF TO object WITH EMPTY KEY.
DATA tr TYPE REF TO tt_c2.
DATA s TYPE tt_s.
DATA voids TYPE STANDARD TABLE OF zvoided WITH EMPTY KEY.
DATA voidtab TYPE zvoided.
DATA w TYPE SORTED TABLE OF ty_c2 WITH UNIQUE KEY table_line.
DATA ws TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY a.
DATA wi TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
DATA wstr TYPE HASHED TABLE OF string WITH UNIQUE KEY table_line.
DATA wr TYPE SORTED TABLE OF REF TO ty_s WITH UNIQUE KEY table_line.
DATA wo TYPE SORTED TABLE OF REF TO object WITH UNIQUE KEY table_line.
DATA wsec TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY
  WITH UNIQUE SORTED KEY sk COMPONENTS table_line.
FIELD-SYMBOLS <t> TYPE tt_c2.
FIELD-SYMBOLS <st> TYPE STANDARD TABLE.
`;

function run(abap: string): string[] {
  return runProgram(definitions + "\nSTART-OF-SELECTION.\n  " + abap, [], undefined, "^(Z|LCL)").map(i => i.getMessage());
}

describe("syntax, CORRESPONDING ... FROM lookup_tab USING, row type of the table", () => {

  const invalid: string[] = [
    "t = CORRESPONDING #( t FROM w USING table_line = table_line ).",
    "t = CORRESPONDING tt_c2( t FROM w USING table_line = table_line ).",
    "DATA(x) = CORRESPONDING tt_c2( t FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( t FROM ws USING a = table_line ).",
    "s = CORRESPONDING #( t FROM ws USING a = table_line ).",
    "s = CORRESPONDING #( t FROM ws USING a = table_line EXCEPT b ).",
    "s = CORRESPONDING #( t FROM w USING table_line = table_line MAPPING a = table_line ).",
    "<st> = CORRESPONDING #( t FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( t FROM wsec USING KEY sk table_line = table_line ).",
    "t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( EXACT t FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( hd[] FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( tr->* FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( <t> FROM w USING table_line = table_line ).",
    "t = CORRESPONDING #( VALUE tt_c2( ) FROM w USING table_line = table_line ).",
    "ints = CORRESPONDING #( ints FROM wi USING table_line = table_line ).",
    "strs = CORRESPONDING #( strs FROM wstr USING table_line = table_line ).",
    "refs = CORRESPONDING #( refs FROM wr USING table_line = table_line ).",
    "objs = CORRESPONDING #( objs FROM wo USING table_line = table_line ).",
  ];
  for (const abap of invalid) {
    it(abap + " gives an error", () => {
      expect(run(abap)).to.deep.equal(["CORRESPONDING, the row type of the table in front of FROM is not a structure"]);
    });
  }

  const valid: string[] = [
    "s = CORRESPONDING #( s FROM ws USING a = a ).",
    // elementary rows of the lookup table
    "s = CORRESPONDING #( s FROM w USING table_line = a ).",
    "s = CORRESPONDING #( s FROM wi USING table_line = b ).",
    // elementary rows of the target
    "t = CORRESPONDING #( s FROM ws USING a = a ).",
    "t = CORRESPONDING #( s FROM w USING table_line = a ).",
    "<st> = CORRESPONDING #( s FROM w USING table_line = a ).",
    // not known
    "s = CORRESPONDING #( voids FROM ws USING a = a ).",
    "s = CORRESPONDING #( voidtab FROM ws USING a = a ).",
    // without a lookup table
    "t = CORRESPONDING #( t ).",
    "s = CORRESPONDING #( t ).",
    "t = CORRESPONDING #( s ).",
    "strs = CORRESPONDING #( t ).",
    "refs = CORRESPONDING #( refs ).",
    "s = CORRESPONDING #( BASE ( s ) t ).",
    "s = CORRESPONDING #( t DISCARDING DUPLICATES ).",
    "s = CORRESPONDING #( t MAPPING a = table_line ).",
  ];
  for (const abap of valid) {
    it(abap + " is fine", () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

});
