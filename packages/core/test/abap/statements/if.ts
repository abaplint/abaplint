import {statementExpectFail, statementType, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release} from "../../../src";

const tests = [
  "IF foo = bar.",
  "IF foo = bar AND moo = boo.",
  "IF lv_column_s CN sy-abcde.",
  "IF ep_style IS REQUESTED.",
  "IF foo NE 0.",
  "IF go_gui IS NOT BOUND.",
  "IF lv_left >= strlen( mv_bits ).",
  "if foobar na 'C'.",
  "IF foo => 0.",
  "IF li_node IS BOUND.",
  "IF sy-tabix BETWEEN from AND to.",
  "IF iv_str CA '/'.",
  "IF iv_param CS iv_type.",
  "IF NOT it_tpool IS INITIAL.",
  "IF NOT it_tpool[] IS INITIAL.",
  "IF ( sy-subrc = 0 AND lines( it_tpool ) = 1 ) OR lines( it_tpool ) = 0.",
  "IF xstrlen( ls_file-file-data ) = 2.",
  "IF lines( lt_lines ) MOD 2 <> 0.",
//  "IF NOT &1 IS INITIAL.",
  "IF foo = bar AND NOT ( foo = bar OR moo = boo ).",
  "IF NOT NOT foo = bar.",
  "IF NOT NOT NOT foo = bar.",
  "IF NOT NOT foo = bar OR moo = boo.",
  "IF foo = bar AND NOT NOT foo IS NOT INITIAL.",
  "IF NOT NOT ( foo = bar ).",
  "IF NOT NOT NOT ( foo = bar AND moo = boo ).",
  "IF lv_devclass NOT IN mt_devclass.",
  "IF lv_statement IN mt_range.",
  "IF iv_branch_name IS SUPPLIED.",
  "IF out EQ abap_false.",
  "IF is_foo O lv_bar.",
  "IF lv_filename NS '.xls'.",
  "IF ( lv_offset + 1 ) MOD 8 = 0.",
  "IF is_item-obj_name IS INITIAL.",
  "IF iv_f < - lv_maxint OR iv_f > lv_maxint.",
  "IF foo = bar OR moo = boo.",
  "IF <field> NOT BETWEEN ls_foo-low AND ls_foo-high.",
  "IF ( foo = bar ).",
  "IF lcl_foo=>check( ).",
  "IF bar =< foo.",
  "if child is INSTANCE OF cl_gui_container.",
  "if not line_exists( added[ function = iv_function ] ).",
  "if foo = bar and line_exists( fcat[ fieldname = 'MOO' ] ).",
  "IF !line_exists( table[ table_line = 'test' ] ).",
  "IF foo(2) = 12 OR foo(2) = 12.",
  "IF foo BYTE-CO bar.",
  "IF data BYTE-NS end.",

  "IF ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ) OR \n" +
  "  ( foo-bar CP 'a' ).",

  "IF foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12\n" +
  "  OR foo(2) = 12.",

  "IF NOT line_exists( lt_eord[ KEY primary_key COMPONENTS matnr = <ls_excel>-matnr \n" +
    "werks = <ls_excel>-werks lifnr = <ls_excel>-lifnr ] ).",
  "IF alv? = ''.",
  "IF gi_tab-field* = 'X'.",
  "if not line_exists( outputs[ table_line->alv = io_alv ] ).",
  "if lv_value <> - 1.",
  "IF a = b EQUIV c = d.",
  "IF foo- = 2.", // "foo-" is an allowed variable name
  "IF ( foo = 'bar').",
  "IF ('bar' = foo ).",
  "IF |{ lv_host CASE = (cl_abap_format=>c_lower) }| EQ 'http'.",
  "IF <foo>-bar IS ASSIGNED.",
  "IF p_all = 'X'OR p_app = 'X'.",
  // literal directly before the closing bracket of a table expression, reported by parser_missing_space
  "IF line_exists( lt_tab[ key1 = lv_key key2 = 'ABC'] ).",
  "IF line_exists( lt_tab[ key1 = lv_key key2 = 'ABC' ] ).",
  "IF lt_tab[ key1 = 'ABC']-field = 'A'.",
  "IF lt_tab[ key1 = 'ABC' ]-field = 'A'.",
];

statementType(tests, "IF", Statements.If);


const versionsOk = [
  {abap: "IF r_e071k->* IS INITIAL.", rel: Release.v756},
];

statementVersionOk(versionsOk, "IF", Statements.If);

// a data object on its own as a condition
const dataObjects = [
  "IF lv_flag.",
  "IF NOT lv_flag.",
  "IF ls_data-flag.",
  "IF lo_obj->mv_flag.",
  "IF zcl_foo=>gv_flag.",
  "IF <fs>-flag.",
  "IF lt_tab[ 1 ]-flag.",
  "IF lv_flag AND NOT lv_other.",
  "IF ( lv_flag ) OR foo = bar.",
].map(abap => ({abap, rel: Release.--N-e-w-e-s-t}));

statementVersionOk(dataObjects, "IF", Statements.If);

// a method call as a condition parses in any release, the syntax check reports the release:
// predicate functions from 702 (line_exists( ) needs a table expression, from 740sp02),
// predicative method calls from 740sp08
const conditionCalls = [
  {abap: "IF contains( val = s sub = `a` ).", rel: Release.v700},
  {abap: "IF NOT contains( val = s sub = `a` ).", rel: Release.v700},
  {abap: "IF contains_any_of( val = s sub = `ab` ).", rel: Release.v700},
  {abap: "IF contains_any_not_of( val = s sub = `ab` ).", rel: Release.v700},
  {abap: "IF matches( val = s regex = `a` ).", rel: Release.v700},
  {abap: "IF foo = bar AND matches( val = s regex = `a` ).", rel: Release.v700},
  {abap: "IF line_exists( t[ 1 ] ).", rel: Release.v740sp02},
  {abap: "IF foo( ).", rel: Release.v700},
  {abap: "IF lo_obj->contains( val = s ).", rel: Release.v700},
];

statementVersionOk(conditionCalls, "IF", Statements.If);

const fails = [
  "IF foo IS NOT NOT INITIAL.",
  "IF foo NOT NOT BETWEEN 1 AND 2.",
];

statementExpectFail(fails, "IF");