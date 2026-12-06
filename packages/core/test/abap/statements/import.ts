import {getStatements, statementType, statementVersionOk, statementVersionFail} from "../_utils";
import {expect} from "chai";
import {Source, Target} from "../../../src/abap/2_statements/expressions";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "IMPORT foo TO bar FROM MEMORY ID 'MOO'.",
  "IMPORT p1 = ls_option FROM DATABASE indx(xl) TO ws_indx ID ws_indx-srtfd.",
  "IMPORT (lt_export) FROM DATA BUFFER cv_attributes.",
  "import l_foo from database ltdx(XL) id 'foobar'.",
  "import field1 field2 field3 from database foobar(sv) id func_key \n" +
    "accepting padding IGNORING CONVERSION ERRORS ACCEPTING TRUNCATION.",
  "IMPORT mv_errty = mv_errty FROM DATA BUFFER p_attributes.",
  "IMPORT dir INTO dir FROM DATABASE bar(ix) ID foo TO moo.",
  "IMPORT foo = bar[] FROM INTERNAL TABLE tab.",
  "IMPORT data TO lt_data FROM SHARED MEMORY indx(aa) ID lv_key.",
  "IMPORT moo TO boo FROM MEMORY ID id ACCEPTING PADDING.",
  "IMPORT tab = data FROM DATABASE /foo/bar(tg) TO ls_target CLIENT '000' ID lc_id.",
  "IMPORT moo TO boo FROM DATABASE bar(ix) ID idmoo\n" +
  "  ignoring conversion errors\n" +
  "  ignoring structure boundaries.",
  "IMPORT p TO moo FROM SHARED BUFFER indx(a1) ID 'MOO'.",
  "IMPORT moo = ls_boo FROM SHARED BUFFER indx(a1) ID 'BAR'.",
  "IMPORT foo TO bar FROM DATABASE moo(aa) CLIENT lv_client ID lv_id IN CHAR-TO-HEX MODE.",
  "IMPORT line TO converted FROM DATABASE foob(aa) ID id USING source IGNORING CONVERSION ERRORS.",
  "IMPORT foo-bar = foo-bar FROM DATABASE datab(aa) ID lv_id USING lv_read.",
  "IMPORT field = field FROM SHARED BUFFER INDX(AA) ID 'FOO' TO var.",
  "IMPORT data = lt_data FROM DATABASE indx(zr) TO lv_data CLIENT lv_clnt ID lc_id.",
  "IMPORT foo = lv_bar FROM DATABASE indx(^a) ID lc_id.",
  "IMPORT <bar> = <bar> FROM DATABASE indx(as) ID lv_bar.",
  "IMPORT foo FROM MEMORY.",
  `IMPORT foo TO bar FROM LOGFILE ID key.`,
  "IMPORT a tab = tab FROM DATABASE indx(yp) ID key.",
];

statementType(tests, "IMPORT", Statements.Import);

const versionsOk = [
  {abap: "IMPORT data = ls_file_item FROM DATA BUFFER lv_result.", rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionOk(versionsOk, "IMPORT", Statements.Import);

const keyUserFail = [
  {abap: `IMPORT foo FROM MEMORY.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `IMPORT data = lt_data FROM DATABASE indx(zr) TO lv_data ID lc_id.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `IMPORT p TO moo FROM SHARED BUFFER indx(a1) ID 'MOO'.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `IMPORT p TO moo FROM SHARED MEMORY indx(a1) ID 'MOO'.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `IMPORT foo TO bar FROM LOGFILE ID key.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "IMPORT KeyUser restrictions");

const keyUserOk = [
  {abap: `IMPORT foo FROM DATA BUFFER lv_buf.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `IMPORT foo FROM INTERNAL TABLE lt_tab.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionOk(keyUserOk, "IMPORT KeyUser allowed", Statements.Import);

it("IMPORT writes CODE PAGE and ENDIAN outputs", () => {
  const node = getStatements("IMPORT payload = text FROM DATA BUFFER buffer CODE PAGE INTO codepage ENDIAN INTO endian.")[0];
  expect(node.findDirectExpressions(Source).map(s => s.concatTokens())).to.deep.equal(["buffer"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["text", "codepage", "endian"]);
});
