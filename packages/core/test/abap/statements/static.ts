import {statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src/version";

const tests = [
  "STATICS foo TYPE c.",
  "STATICS st_obj_serializer_map TYPE SORTED TABLE OF ty_obj_serializer_map WITH UNIQUE KEY item.",
  "statics tx_title(40) type c.",
  "statics l_heading.",
  "STATICS sv_first TYPE abap_bool VALUE abap_true.",
  "STATICS asdf/foo/bar TYPE i.",
  "STATICS stat(255).",
  "STATICS lv_stat1 TYPE c LENGTH 1.",
  "STATICS foo TYPE p DECIMALS 2.",
  "STATICS foo TYPE p DECIMALS k2.",
  "STATICS lv_stat2 LENGTH 1 TYPE c.",
  "STATICS lv_stat2 TYPE c LENGTH '1' & '2'.",
  "STATICS foo-bar TYPE i.",
  `STATICS t_set(100) OCCURS 0 WITH HEADER LINE.`,
];

statementType(tests, "STATIC", Statements.Static);

statementExpectFail([
  "STATIC foo TYPE i.",
  "STATIC foo(10) TYPE c.",
  "STATIC foo TYPE STANDARD TABLE OF i WITH DEFAULT KEY.",
], "STATIC");

statementVersionFail([
  {abap: "STATICS lv_count TYPE i.", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "STATICS not allowed in KeyUser");