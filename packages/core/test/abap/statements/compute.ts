import {statementType, statementVersionFail, statementExpectFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "COMPUTE exact <foo> = bar.",
  "COMPUTE x = 3.",
  "COMPUTE x = y = 3.",
  "COMPUTE x = y = 3 + 1.",
  "COMPUTE x = y = z = 3 + 1.",
  "COMPUTE <fs>-x = ref->y = tab[ 1 ]-z = 3.",
  "COMPUTE exact = 3.",
  "COMPUTE exact = y = 3.",
];

statementType(tests, "COMPUTE", Statements.Compute);

statementExpectFail([
  "COMPUTE EXACT x = y = 3.",
  "COMPUTE x = y = .",
  "COMPUTE x += 3.",
], "COMPUTE");

const versionsFail = [
  {abap: `COMPUTE exact <foo> = bar.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "COMPUTE");

const keyUserFail = [
  {abap: `COMPUTE lv = 1 + 2.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "COMPUTE KeyUser restrictions");
