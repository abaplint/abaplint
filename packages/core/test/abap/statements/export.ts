import {statementType, statementVersionFail, statementVersionOk, statementExpectFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "EXPORT foo TO MEMORY ID 'MOO'.",
  "EXPORT list = it_list TO DATA BUFFER lv_xstring COMPRESSION ON.",
  "EXPORT mv_errty = mv_errty TO DATA BUFFER p_attributes.",
  "EXPORT (lt_export) TO DATA BUFFER lv_attributes.",
  "EXPORT lt_table1 lt_table2 TO MEMORY ID L_MEMID.",
  "export lt_dump to database LTCX(LT) id ls_key.",
  "EXPORT p1 = is_option TO DATABASE indx(xl) FROM ws_indx ID ws_indx-srtfd.",
  "EXPORT tab = tab TO DATABASE foo(tx) ID bar FROM moo.",
  "EXPORT foo = lt_foo TO DATABASE indx(rt) FROM indx_wa CLIENT sy-mandt ID lv_id.",
  "EXPORT foo = <bar> TO INTERNAL TABLE tab.",
  "EXPORT tab = lt_tab TO SHARED MEMORY bar(aa) ID lv_id.",
  "EXPORT size = l_size TO DATA BUFFER ls_foo-data COMPRESSION OFF.",
  "EXPORT data_tab FROM it_data TO DATABASE foobar(fo) FROM gs_field ID key USING var.",
  "EXPORT lv_flag FROM lv_flag TO SHARED BUFFER indx(ar) ID 'BLAH'.",
  "EXPORT itab = l_log_itab TO DATABASE foobar(aa) ID l_key FROM l_wa code page hint l_settings-field.",
  "EXPORT tclass = lv_foo lv_bar TO MEMORY ID 'ID'.",
  "EXPORT foo-bar moo-boo TO MEMORY ID 'ABCD'.",
  "EXPORT field = field TO SHARED BUFFER INDX(AB) ID 'FOO' FROM var.",
//  "EXPORT <wa> = <wa> TO DATABASE foobar(aa) ID me->name FROM l_wa.",
  "EXPORT data = lt_data TO DATABASE indx(zr) FROM lv_indx CLIENT lv_clnt ID lc_id.",

  `EXPORT basics FROM h_basics
    addons FROM <h_addons>
    version FROM h_version
    TO DATABASE rfdt(kk) ID h_runkey.`,

  `EXPORT $hcat1 TO MEMORY ID sy-uname.`,
  "EXPORT <tab> FROM <tab> TO DATABASE bar(as) FROM fr ID id.",
  "EXPORT gi_inptab[] TO MEMORY ID sy-repid.",
  "EXPORT foo TO MEMORY.",
  "export *zfoobar-field to memory.",
  `EXPORT 'BAR' TO MEMORY ID 'FOO'.`,
  `EXPORT h_sch_pos 'C' TO DATABASE indx(sd) ID h_srtfd.`,
  `EXPORT moo1 FROM lv_moo1 TO DATABASE indx(~a) ID lv_id.`,
  `EXPORT ok-code = ok-code TO MEMORY ID 'OK-CODE'.`,
];

statementType(tests, "EXPORT", Statements.Export);

statementExpectFail([
  `EXPORT 'C' = foo TO MEMORY ID 'FOO'.`,
  `EXPORT 'C' FROM foo TO MEMORY ID 'FOO'.`,
  `EXPORT foo 'C' FROM bar TO MEMORY ID 'FOO'.`,
], "EXPORT, literal as parameter name");

const keyUserFail = [
  {abap: `EXPORT foo TO MEMORY ID 'MOO'.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `EXPORT data = lt_data TO DATABASE indx(zr) FROM lv_indx ID lc_id.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `EXPORT foo TO SHARED BUFFER indx(AB) ID 'FOO' FROM var.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `EXPORT foo TO SHARED MEMORY indx(AB) ID 'FOO' FROM var.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "EXPORT KeyUser restrictions");

const keyUserOk = [
  {abap: `EXPORT foo TO DATA BUFFER lv_buf.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `EXPORT foo TO INTERNAL TABLE lt_tab.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionOk(keyUserOk, "EXPORT KeyUser allowed", Statements.Export);