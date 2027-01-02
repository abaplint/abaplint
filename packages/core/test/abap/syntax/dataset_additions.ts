import {expect} from "chai";
import {statementType, statementExpectFail, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {LanguageVersion, Release} from "../../../src";
import {runProgram} from "./_syntax_utils";

statementType([
  "OPEN DATASET f FOR INPUT IN LEGACY BINARY MODE BIG ENDIAN.",
  "OPEN DATASET f FOR INPUT IN LEGACY TEXT MODE LITTLE ENDIAN CODE PAGE cp.",
  "OPEN DATASET f FOR INPUT IN LEGACY TEXT MODE BIG ENDIAN CODE PAGE cp WITH SMART LINEFEED AT POSITION pos MESSAGE m.",
  "OPEN DATASET f IN LEGACY BINARY MODE LITTLE ENDIAN FOR INPUT.",
  "OPEN DATASET f FOR INPUT IN LEGACY TEXT MODE LITTLE ENDIAN MESSAGE m CODE PAGE cp.",
], "OPEN DATASET, byte order", Statements.OpenDataset);

statementExpectFail([
  "OPEN DATASET f FOR INPUT IN BINARY MODE BIG ENDIAN.",
  "OPEN DATASET f FOR INPUT IN TEXT MODE ENCODING DEFAULT LITTLE ENDIAN.",
  "OPEN DATASET f FOR INPUT IN LEGACY BINARY MODE CODE PAGE cp BIG ENDIAN.",
  "OPEN DATASET f IN LEGACY BINARY MODE FOR INPUT BIG ENDIAN.",
], "OPEN DATASET, byte order");

statementType([
  "TRUNCATE DATASET f AT POSITION pos.",
  "TRUNCATE DATASET f AT POSITION 10.",
  "TRUNCATE DATASET f AT POSITION ls-pos.",
  "TRUNCATE DATASET f AT POSITION lr->*.",
], "TRUNCATE DATASET, AT POSITION", Statements.TruncateDataset);

statementExpectFail([
  "TRUNCATE DATASET f.",
  "TRUNCATE DATASET f AT POSITION.",
  "TRUNCATE DATASET f AT POSITION END OF FILE.",
  "TRUNCATE DATASET f AT POSITION pos + 1.",
  "TRUNCATE DATASET f AT POSITION abs( pos ).",
], "TRUNCATE DATASET, AT POSITION");

statementType([
  "SET DATASET f ATTRIBUTES attr.",
  "SET DATASET f POSITION pos ATTRIBUTES attr.",
  "SET DATASET f POSITION END OF FILE ATTRIBUTES attr.",
  "SET DATASET f ATTRIBUTES attr POSITION pos.",
  "SET DATASET f ATTRIBUTES attr POSITION END OF FILE.",
  "SET DATASET f ATTRIBUTES ls-attr.",
], "SET DATASET, ATTRIBUTES", Statements.SetDataset);

statementExpectFail([
  "SET DATASET f.",
  "SET DATASET f POSITION pos POSITION pos.",
  "SET DATASET f ATTRIBUTES VALUE #( ).",
], "SET DATASET, ATTRIBUTES");

statementVersionFail([
  {abap: "TRUNCATE DATASET f AT POSITION pos.", rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: "SET DATASET f ATTRIBUTES attr.", rel: Release.Newest, langVer: LanguageVersion.Cloud},
], "dataset additions");

describe("syntax.ts, additions of OPEN, TRUNCATE and SET DATASET", () => {
  const messages = (abap: string) => runProgram(abap).map(i => i.getMessage());

  it("ok, declared operands", () => {
    expect(messages(`DATA f TYPE string.
DATA pos TYPE i.
DATA cp TYPE c LENGTH 4.
DATA attr TYPE dset_changeable_attributes.
OPEN DATASET f FOR INPUT IN LEGACY TEXT MODE LITTLE ENDIAN CODE PAGE cp.
TRUNCATE DATASET f AT POSITION pos.
TRUNCATE DATASET f AT POSITION 10.
TRUNCATE DATASET f AT CURRENT POSITION.
SET DATASET f ATTRIBUTES attr.
SET DATASET f POSITION pos ATTRIBUTES attr.`)).to.deep.equal([]);
  });

  it("error, unknown position of TRUNCATE DATASET", () => {
    expect(messages(`DATA f TYPE string.
TRUNCATE DATASET f AT POSITION lv_undefined.`)).to.deep.equal([`"lv_undefined" not found, findTop`]);
  });

  it("error, unknown attributes of SET DATASET", () => {
    expect(messages(`DATA f TYPE string.
SET DATASET f ATTRIBUTES lv_undefined.`)).to.deep.equal([`"lv_undefined" not found, findTop`]);
  });

  it("error, unknown attributes after POSITION", () => {
    expect(messages(`DATA f TYPE string.
SET DATASET f POSITION 1 ATTRIBUTES lv_undefined.`)).to.deep.equal([`"lv_undefined" not found, findTop`]);
  });
});
