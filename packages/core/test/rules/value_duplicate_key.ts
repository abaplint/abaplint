import {ValueDuplicateKey} from "../../src/rules";
import {testRule} from "./_utils";

const types = `TYPES: BEGIN OF ty_sub, x TYPE i, END OF ty_sub.
TYPES: BEGIN OF ty, id TYPE c LENGTH 5, num TYPE i, val TYPE string, sub TYPE ty_sub, END OF ty.
TYPES: BEGIN OF ty_inc, val TYPE string.
INCLUDE TYPE ty_sub AS grp.
TYPES END OF ty_inc.
TYPES ty_hashed TYPE HASHED TABLE OF ty WITH UNIQUE KEY id.
TYPES ty_two TYPE SORTED TABLE OF ty WITH UNIQUE KEY id num.
TYPES ty_nonunique TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY id.
TYPES ty_standard TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES ty_strings TYPE SORTED TABLE OF string WITH UNIQUE KEY table_line.
TYPES ty_line TYPE HASHED TABLE OF ty_sub WITH UNIQUE KEY table_line.
TYPES ty_include TYPE HASHED TABLE OF ty_inc WITH UNIQUE KEY x.
TYPES ty_nested TYPE HASHED TABLE OF ty WITH UNIQUE KEY sub.
TYPES ty_secondary TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH UNIQUE HASHED KEY sec COMPONENTS id.
DATA lv_id TYPE c LENGTH 5.
DATA ls_row TYPE ty.
DATA ls_sub TYPE ty_sub.
DATA lt_rows TYPE ty_hashed.
CONSTANTS lc_id TYPE c LENGTH 5 VALUE 'A'.
`;

const tests = [
  {abap: "parser error.", cnt: 0},
  {abap: types + `lt_rows = VALUE #( ( id = 'A' num = 1 ) ( id = 'A' num = 2 ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = 'A' ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = 'B' ) ( id = 'A' ) ( id = 'A' ) ).`, cnt: 2},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( ID = 'A  ' ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = \`A\` ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = 'B' ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = 'a' ) ).`, cnt: 0},

  // two components
  {abap: types + `DATA(res) = VALUE ty_two( ( id = 'A' num = 1 ) ( id = 'A' num = 2 ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_two( ( id = 'A' num = 1 ) ( num = 1 id = 'A' val = \`x\` ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_two( ( id = 'A' num = 1 ) ( id = 'A' ) ).`, cnt: 0},

  // a component that is not given is initial
  {abap: types + `DATA(res) = VALUE ty_two( ( id = 'A' ) ( id = 'A' ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( num = 1 ) ( num = 2 ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( ) ( ) ).`, cnt: 1},

  // in front of the rows
  {abap: types + `DATA(res) = VALUE ty_hashed( id = 'A' ( num = 1 ) ( num = 2 ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_hashed( id = 'A' ( num = 1 ) id = 'B' ( num = 2 ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( id = 'A' ( num = 1 ) ( id = 'B' ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( BASE lt_rows ( id = 'A' ) ( id = 'A' ) ).`, cnt: 1},

  // table_line
  {abap: types + `DATA(res) = VALUE ty_strings( ( \`A\` ) ( \`A\` ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_strings( ( \`A\` ) ( \`A \` ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_line( ( x = 1 ) ( x = 1 ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_line( ( x = 1 ) ( x = 2 ) ).`, cnt: 0},

  // not known
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = lv_id ) ( id = lv_id ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = lc_id ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( ls_row ) ( ls_row ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( LINES OF lt_rows ) ( LINES OF lt_rows ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( FOR row IN lt_rows ( id = 'A' ) ( id = 'A' ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_include( ( grp = ls_sub ) ( grp = ls_sub ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_include( ( x = 1 ) ( x = 1 val = \`A\` ) ).`, cnt: 1},
  {abap: types + `DATA(res) = VALUE ty_nested( ( sub-x = 1 ) ( sub-x = 2 ) ).`, cnt: 0},

  // no unique primary key
  {abap: types + `DATA(res) = VALUE ty_nonunique( ( id = 'A' ) ( id = 'A' ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_standard( ( id = 'A' ) ( id = 'A' ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_secondary( ( id = 'A' ) ( id = 'A' ) ).`, cnt: 0},
  {abap: types + `DATA(res) = VALUE ty_hashed( ( id = 'A' ) ( id = 'A' ) ).\nWRITE lv_missing.`, cnt: 0},
];

testRule(tests, ValueDuplicateKey);
