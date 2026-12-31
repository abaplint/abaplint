import {statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "FIELD-GROUPS test.",
  "FIELD-GROUPS op-raster.",
  "FIELD-GROUPS header op-raster.",
];

statementType(tests, "FIELD GROUP", Statements.FieldGroup);

const versionsFail = [
  {abap: `FIELD-GROUPS test.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "FIELD-GROUPS");
