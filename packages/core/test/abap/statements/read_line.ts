import {expect} from "chai";
import {getStatements, statementType, statementVersionFail} from "../_utils";
import {ExpressionNode} from "../../../src/abap/nodes";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "READ LINE lv_line LINE VALUE INTO lv_text.",
  "read line sy-index field value lv_val into lv_target.",
  "READ LINE sy-index FIELD VALUE mark.",
  "READ LINE sy-index.",
  "READ LINE 2 INDEX 0.",
  "read line ls_header-linno of page ls_header-pagno index sy-lsind field value <lv_val>.",
  "READ LINE lv_line OF CURRENT PAGE.",
  "READ CURRENT LINE FIELD VALUE foo bar.",
];

statementType(tests, "READ LINE", Statements.ReadLine);

const versionsFail = [
  {abap: `READ LINE lv_line LINE VALUE INTO lv_text.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "READ LINE");

describe("ReadLine, the field list ends at the next addition", () => {
  const exp = (abap: string) => {
    const statement = getStatements(abap)[0];
    expect(statement.get()).to.be.instanceof(Statements.ReadLine);
    return statement.getChildren().filter(c => c instanceof ExpressionNode).map(c => c.concatTokens());
  };

  const fields: {abap: string, expected: string[]}[] = [
    {abap: "READ LINE 1 FIELD VALUE f1 INTO g1 f2 LINE VALUE INTO x.", expected: ["1", "f1", "g1", "f2", "x"]},
    {abap: "READ LINE 1 FIELD VALUE f1 f2 INTO g2 INDEX 3.", expected: ["1", "f1", "f2", "g2", "3"]},
    {abap: "READ LINE 1 FIELD VALUE f1 INDEX sy-lsind.", expected: ["1", "f1", "sy-lsind"]},
    {abap: "READ LINE 1 FIELD VALUE f1 OF PAGE p INDEX i.", expected: ["1", "f1", "p", "i"]},
    {abap: "READ LINE 1 FIELD VALUE f1 OF CURRENT PAGE.", expected: ["1", "f1"]},
    {abap: "READ LINE 1 FIELD VALUE line index INTO page.", expected: ["1", "line", "index", "page"]},
  ];

  for (const {abap, expected} of fields) {
    it(abap, () => {
      expect(exp(abap)).to.deep.equal(expected);
    });
  }
});
