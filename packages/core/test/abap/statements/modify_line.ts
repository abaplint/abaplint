import {expect} from "chai";
import {getStatements, statementType, statementVersionFail} from "../_utils";
import {ExpressionNode} from "../../../src/abap/nodes";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "MODIFY LINE sy-index FIELD VALUE lv_val FROM gc_false.",
  "MODIFY CURRENT LINE FIELD VALUE mark FROM space.",
  "modify line lineno.",
  "modify line 2.",
  "MODIFY LINE 2 INDEX 0 FIELD VALUE val.",
  "modify line 1 index 0 field value foo bar boo.",
  "modify line 2 of page lv_pagno index sy-lsind field format <lv_format> INVERSE = lv_inverse.",
  "modify line ls_row-linno of page ls_row-pagno index sy-lsind field value gv_mark from lv_selected.",
  "modify line l_index index sy-lsind line format input off.",
  "MODIFY LINE foo-bar INDEX 0 LINE VALUE FROM l_bar.",
  "MODIFY CURRENT LINE FIELD VALUE gv_line FIELD FORMAT lv_format INPUT = lv_input.",
  "MODIFY LINE l_line OF CURRENT PAGE LINE FORMAT INPUT OFF.",
  "MODIFY LINE line FIELD FORMAT new INTENSIFIED ON.",
  "MODIFY CURRENT LINE LINE FORMAT RESET FIELD VALUE txt FROM TEXT-001.",
  "MODIFY LINE line FIELD FORMAT new INTENSIFIED OFF.",
  "MODIFY CURRENT LINE LINE FORMAT RESET COLOR 7.",
  "MODIFY CURRENT LINE LINE FORMAT INTENSIFIED.",
  "MODIFY LINE sy-index FIELD VALUE val FROM var.",
  "MODIFY CURRENT LINE LINE FORMAT INVERSE COLOR 5 FIELD VALUE foo-bar.",
  `MODIFY CURRENT LINE LINE FORMAT COLOR COL_NORMAL RESET FIELD FORMAT fmt COLOR COL_KEY.`,
  `MODIFY CURRENT LINE LINE FORMAT INPUT OFF INVERSE RESET INTENSIFIED.`,
  `MODIFY LINE line LINE FORMAT  COLOR COL_NEGATIVE
                    FIELD FORMAT foo-flg_sel INPUT OFF
                    FIELD VALUE  foo-flg_sel FROM SPACE.`,
  `MODIFY CURRENT LINE LINE FORMAT COLOR 2.`,
  `MODIFY CURRENT LINE LINE FORMAT INTENSIFIED OFF.`,
  `MODIFY LINE sy-index LINE FORMAT INTENSIFIED OFF.`,
  `MODIFY CURRENT LINE FIELD FORMAT icon_4 HOTSPOT ON.`,
  `MODIFY LINE sdf FIELD FORMAT sdf INPUT.`,
  `MODIFY LINE n LINE FORMAT INVERSE ON.`,
  `MODIFY LINE n LINE FORMAT INVERSE OFF.`,
  `MODIFY LINE n LINE FORMAT INVERSE = lv_inverse INPUT ON.`,
];

statementType(tests, "MODIFY LINE", Statements.ModifyLine);

const versionsFail = [
  {abap: `MODIFY LINE sy-index FIELD VALUE lv_val FROM gc_false.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "MODIFY");

describe("ModifyLine, the field list ends at the next addition", () => {
  const exp = (abap: string) => {
    const statement = getStatements(abap)[0];
    expect(statement.get()).to.be.instanceof(Statements.ModifyLine);
    return statement.getChildren().filter(c => c instanceof ExpressionNode).map(c => c.concatTokens());
  };

  const fields: {abap: string, expected: string[]}[] = [
    {abap: "MODIFY LINE 2 FIELD VALUE f1 FROM g1 f2 LINE FORMAT INTENSIFIED.", expected: ["2", "f1", "g1", "f2"]},
    {abap: "MODIFY LINE 2 FIELD VALUE f1 LINE VALUE FROM x.", expected: ["2", "f1", "x"]},
    {abap: "MODIFY LINE 2 FIELD VALUE f1 f2 FROM g2 INDEX 0.", expected: ["2", "f1", "f2", "g2", "0"]},
    {abap: "MODIFY LINE 2 FIELD VALUE f1 FIELD FORMAT f1 INPUT OFF.", expected: ["2", "f1", "f1"]},
    {abap: "MODIFY LINE 2 FIELD VALUE f1 OF PAGE p INDEX i.", expected: ["2", "f1", "p", "i"]},
    {abap: "MODIFY LINE 2 FIELD VALUE f1 OF CURRENT PAGE.", expected: ["2", "f1"]},
    {abap: "MODIFY LINE 2 FIELD VALUE line index FROM page.", expected: ["2", "line", "index", "page"]},
  ];

  for (const {abap, expected} of fields) {
    it(abap, () => {
      expect(exp(abap)).to.deep.equal(expected);
    });
  }
});
