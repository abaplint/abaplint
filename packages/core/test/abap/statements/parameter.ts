import {statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "PARAMETERS p_insp TYPE sciins_inf-inspecname OBLIGATORY.",
  "PARAMETERS p_glob TYPE c RADIOBUTTON GROUP g1 DEFAULT 'X'.",
  "parameters p_user   TYPE sci_dynp-usr DEFAULT sy-uname.",
  "PARAMETERS p_objs   TYPE sci_dynp-i_objs OBLIGATORY.",
  "PARAMETERS p_foobar   TYPE sdfs LOWER CASE DEFAULT 'asdf'.",
  "PARAMETERS p_up TYPE string LOWER CASE MEMORY ID gr8.",
  "PARAMETERS write TYPE asdf AS LISTBOX VISIBLE LENGTH 40 LOWER CASE OBLIGATORY DEFAULT 'sdf'.",
  "PARAMETER p_local  RADIOBUTTON GROUP g1.",
  "PARAMETERS p_path  TYPE string LOWER CASE MODIF ID pat.",
  "parameter p_def type c default ' ' as checkbox.",
  "parameters p_size default 1000 type i.",
  "PARAMETERS rb_down RADIOBUTTON GROUP rb1 USER-COMMAND space.",
  "PARAMETERS p_mail TYPE so_dli_nam OBLIGATORY MATCHCODE OBJECT zfoobar.",
  "PARAMETER p_url  TYPE string LOWER CASE VISIBLE LENGTH 40.",
  "PARAMETERS p_backfn TYPE text40 NO-DISPLAY.",
  "PARAMETERS cb_errl AS CHECKBOX DEFAULT 'X'.",
  "PARAMETER p_top  TYPE i DEFAULT 100 OBLIGATORY.",
  "PARAMETERS p_aid LIKE toaom-archiv_id OBLIGATORY.",
  "PARAMETERS p_file(128) TYPE c LOWER CASE OBLIGATORY DEFAULT 'C:\\filename.xls'.",
  "PARAMETERS p_mail TYPE c LENGTH 40 LOWER CASE.",
  "PARAMETERS p1 TYPE c LENGTH k3.",
  "PARAMETERS p2 TYPE c LENGTH cs-i LOWER CASE.",
  "PARAMETERS p3 TYPE c LENGTH lif=>gc_len.",
  "PARAMETERS moo-boo LIKE foo-bar.",
  "parameters foo radiobutton group 123.",
  "PARAMETERS foo TYPE bar-moo VALUE CHECK DEFAULT '*'.",
  "PARAMETER moo TYPE /foo/bar MODIF ID 011.",
  "PARAMETERS p_bar TYPE /foo/bar AS LISTBOX USER-COMMAND baar VISIBLE LENGTH 35.",
  "PARAMETERS value TYPE p LENGTH 5 DECIMALS 1.",
  "PARAMETERS value TYPE p LENGTH 5 DECIMALS k3 DEFAULT 1.",
  "PARAMETERS value TYPE p DECIMALS cs-i LENGTH 5.",
  "PARAMETERS value TYPE p DECIMALS lif=>g.",
  "PARAMETERS value TYPE p DECIMALS '3' OBLIGATORY.",
  "PARAMETERS p_foo USER-COMMAND 01 AS CHECKBOX.",
  "PARAMETERS p_data01 LIKE (p_type01) MODIF ID 01 VALUE CHECK.",
  "parameters bar like sy-ucomm.",
  "parameters bar like sy-ucomm memory id 123.",
  "PARAMETERS p_layout TYPE slis_vari MEMORY ID sy-repid NO-DISPLAY.",
  "PARAMETERS %blah RADIOBUTTON GROUP func MODIF ID old DEFAULT 'X'.",
  "PARAMETERS p_foo LIKE moo-boo-loo MODIF ID foo.",
  "PARAMETERS p_sel TYPE char10 OBLIGATORY AS LISTBOX VISIBLE LENGTH 15 DEFAULT 'BAR' USER-COMMAND ukey.",
  "PARAMETERS ?trans TYPE trkorr.",
  `PARAMETERS ldb_abc NO-DISPLAY DEFAULT 'X' FOR TABLE tab.`,
  `PARAMETERS dy_bar LIKE foo-bar FOR TABLE tab VALUE-REQUEST.`,
  `PARAMETERS sdf RADIOBUTTON GROUP a DEFAULT 'X' USER-COMMAND ?.`,
  `PARAMETERS p_exec RADIOBUTTON GROUP rb1 DEFAULT 'X'user-command ucomm.`,
  `PARAMETERS sdf RADIOBUTTON GROUP a USER-COMMAND /0.`,
  `PARAMETERS p_spmon LIKE s513-spmon+2(4).`,
  `PARAMETERS p_a AS CHECKBOX USER-COMMAND =ente.`,
  `PARAMETERS p_b RADIOBUTTON GROUP g1 DEFAULT 'X' USER-COMMAND =ente MODIF ID m01.`,
  `PARAMETERS p_c AS CHECKBOX USER-COMMAND cli-.`,
  `PARAMETERS p_c AS CHECKBOX USER-COMMAND cli+ MODIF ID m01.`,
  `PARAMETERS p_c AS CHECKBOX USER-COMMAND text-013.`,
];

statementType(tests, "PARAMETER", Statements.Parameter);

const versionsFail = [
  {abap: `PARAMETERS p_insp TYPE sciins_inf-inspecname OBLIGATORY.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "PARAMETER");

statementExpectFail([
  "PARAMETERS p TYPE i DEFAULT - 1.",
  "PARAMETERS p TYPE c LENGTH k3 + 1.",
  "PARAMETERS p TYPE p DECIMALS 1 + 1.",
  "PARAMETERS p TYPE p DECIMALS k3 + 1.",
  "PARAMETERS p TYPE p DECIMALS - 3.",
  "PARAMETERS p TYPE p DECIMALS ( 3 ).",
  "PARAMETERS p TYPE p DECIMALS lcl=>m( ).",
  "PARAMETERS p TYPE p DECIMALS strlen( 'abc' ).",
  "PARAMETERS p TYPE p DECIMALS CONV i( 3 ).",
  "PARAMETERS p TYPE p DECIMALS |3|.",
  "PARAMETERS p TYPE c LENGTH 9 VISIBLE LENGTH k3.",
], "PARAMETER");
