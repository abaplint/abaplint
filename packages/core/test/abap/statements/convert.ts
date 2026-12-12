import {statementType, statementVersion, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {LanguageVersion, Release, Version} from "../../../src/version";

const tests = [
  "CONVERT TIME STAMP lv_stamp TIME ZONE tz INTO DATE dat TIME tim DAYLIGHT SAVING TIME dst.",
  "CONVERT TIME STAMP obj->stru~created TIME ZONE sy-zonlo INTO DATE lv_date TIME lv_time.",
  "CONVERT TIME STAMP <foo>-bar TIME ZONE me->zone INTO TIME lv_time.",

  "CONVERT TIME STAMP iv_timestamp TIME ZONE iv_timezone INTO DATE lv_date.",
  "convert time t date d into time stamp lv_ts time zone 'UTC   '.",

  "CONVERT DATE lv_date TIME lv_time INTO TIME STAMP rv_time TIME ZONE '      '.",
  "CONVERT DATE iv_date INTO TIME STAMP lv_stamp TIME ZONE lv_zone.",
  "CONVERT DATE SY-DATUM INTO INVERTED-DATE lv_inv.",
  "convert date lv_date time lv_time daylight saving time 'X' into time stamp lv_tstmp time zone lv_tzone.",

  "CONVERT INVERTED-DATE lv_foo INTO DATE lv_bar.",

  `CONVERT UTCLONG val INTO DATE DATA(dat) TIME DATA(tim) DAYLIGHT SAVING TIME DATA(dst) TIME ZONE 'EST'.`,
  `CONVERT DATE dat TIME tim DAYLIGHT SAVING TIME 'X' TIME ZONE 'EST' INTO UTCLONG DATA(time_stamp).`,
  `CONVERT UTCLONG ls_foo-ref->stamp
    INTO DATE <ls_bar>-date
    TIME <ls_bar>-time
    FRACTIONAL SECONDS DATA(frac)
    DAYLIGHT SAVING TIME DATA(dst)
    TIME ZONE sy-zonlo.`,

  "CONVERT KEY OF zi_root FROM pid TO DATA(key).",
  "CONVERT KEY OF /foo/bar FROM ls_mapped-pid TO ls_key.",
];

statementType(tests, "CONVERT", Statements.Convert);

const versionsOk = [
  {abap: "CONVERT DATE dat TIME tim TIME ZONE tz INTO UTCLONG ts.", rel: Version.OpenABAP},
  {abap: "CONVERT UTCLONG ts TIME ZONE tz INTO DATE ls_result-date TIME ls_result-time DAYLIGHT SAVING TIME ls_result-dst.", rel: Version.OpenABAP},
  {abap: "CONVERT KEY OF zi_root FROM pid TO key.", rel: Version.OpenABAP},
];

statementVersionOk(versionsOk, "CONVERT", Statements.Convert);

statementVersion([
  {abap: "CONVERT KEY OF zi_root FROM pid TO DATA(key).", rel: Version.v754},
], "CONVERT", Statements.Convert);

statementVersionFail([
  {abap: "CONVERT KEY OF zi_root FROM pid TO key.", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "CONVERT KEY OF KeyUser restrictions");
