import {statementType, statementVersion, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {LanguageVersion, Release, Version} from "../../../src/version";

const tests = [
  "CONVERT KEY OF zi_root FROM pid TO DATA(key).",
  "CONVERT KEY OF /foo/bar FROM ls_mapped-pid TO ls_key.",
];

statementType(tests, "CONVERT KEY", Statements.ConvertKey);

statementVersionOk([
  {abap: "CONVERT KEY OF zi_root FROM pid TO key.", rel: Version.OpenABAP},
], "CONVERT KEY", Statements.ConvertKey);

statementVersion([
  {abap: "CONVERT KEY OF zi_root FROM pid TO DATA(key).", rel: Version.v754},
], "CONVERT KEY", Statements.ConvertKey);

statementVersionFail([
  {abap: "CONVERT KEY OF zi_root FROM pid TO key.", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "CONVERT KEY OF KeyUser restrictions");
