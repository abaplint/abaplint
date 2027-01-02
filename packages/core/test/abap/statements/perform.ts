import {statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "PERFORM set_pf_status IN PROGRAM rsdbrunt IF FOUND.",
  "PERFORM create_variant USING <ls_classdf>-clsname.",
  "PERFORM upfile CHANGING p_upfile.",
  "PERFORM run(zprogram) USING foo bar moo.",
  "PERFORM (lv_form) IN PROGRAM.",
  "perform (lv_form) in program (lv_prog) changing lv_foo if found.",
  "PERFORM sub TABLES bar USING foo.",
  "PERFORM run.",
  "PERFORM run(zfoobar).",
  "PERFORM send ON COMMIT.",
  "perform moo in program zbar if found using foo changing bar.",
  "PERFORM moo ON COMMIT LEVEL lv_level.",
  "PERFORM moo ON ROLLBACK.",
  "PERFORM read_*table(zfoo) USING code.",
  "PERFORM %run IN PROGRAM (L_REPID) CHANGING foo.",
  "PERFORM foo(zbar) IF FOUND USING l_data CHANGING l_chg.",
  "PERFORM foo?.",
  "PERFORM ru$n$.",
  `perform sy-index of v01 v02 v03 v04.`,
  `PERFORM 1 OF foo bar.`,
  `PERFORM -1 OF foo bar.`,
  `PERFORM '1' OF foo.`,
  `PERFORM lcl=>pos OF foo bar.`,
  `PERFORM ref->* OF foo bar.`,
  `PERFORM <n> OF foo bar.`,
  `PERFORM txt+1(1) OF foo bar.`,
  `PERFORM of.`,
  `PERFORM of USING foo.`,
];

statementType(tests, "PERFORM", Statements.Perform);

const versionsFail = [
  {abap: `PERFORM run(zfoobar).`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "PERFORM");

statementExpectFail([
  "PERFORM foo USING 1 + 2.",
  "PERFORM i OF.",
  "PERFORM i + 1 OF foo bar.",
  "PERFORM ( i ) OF foo bar.",
  "PERFORM (i) OF foo bar.",
  "PERFORM lcl=>pos( ) OF foo bar.",
  "PERFORM lines( tab ) OF foo bar.",
  "PERFORM CONV i( 1 ) OF foo bar.",
  "PERFORM |1| OF foo bar.",
  "PERFORM i OF (name) bar.",
  "PERFORM i OF foo(zfoo) bar(zfoo).",
  "PERFORM i OF foo 'bar'.",
  "PERFORM 1 IN PROGRAM zfoo OF foo bar.",
], "PERFORM");
