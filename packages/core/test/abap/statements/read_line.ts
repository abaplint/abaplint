import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import {expect} from "chai";
import {ReadDataObject, Source, Target} from "../../../src/abap/2_statements/expressions";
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
statementExpectFail(["READ LINE 1 FIELD VALUE 1 + 1 INTO output."], "READ LINE");

const versionsFail = [
  {abap: `READ LINE lv_line LINE VALUE INTO lv_text.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "READ LINE");

it("READ LINE writes fields without INTO and reads field operands before INTO", () => {
  const node = getStatements("READ CURRENT LINE FIELD VALUE first second INTO result third.")[0];
  expect(node.findDirectExpressions(ReadDataObject).map(s => s.concatTokens())).to.deep.equal(["second"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["first", "result", "third"]);
});

it("READ LINE resolves additions after FIELD VALUE", () => {
  const node = getStatements("READ LINE 1 FIELD VALUE mark INDEX idx OF PAGE 2 LINE VALUE INTO text.")[0];
  expect(node.findDirectExpressions(Source).map(s => s.concatTokens())).to.deep.equal(["1", "idx", "2"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["mark", "text"]);
});

it("READ LINE can still use keywords as field names", () => {
  const node = getStatements("READ CURRENT LINE FIELD VALUE mark index of page.")[0];
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["mark", "index", "of", "page"]);
});

it("READ LINE resolves a field named INTO before a page addition", () => {
  const node = getStatements("READ LINE 1 FIELD VALUE mark into OF PAGE 2 LINE VALUE INTO line_out.")[0];
  expect(node.findDirectExpressions(Source).map(s => s.concatTokens())).to.deep.equal(["1", "2"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["mark", "into", "line_out"]);
});

it("READ LINE preserves an explicit INTO pair with a keyword-named receiver", () => {
  const node = getStatements("READ LINE 1 FIELD VALUE mark INTO index idx.")[0];
  expect(node.findDirectExpressions(ReadDataObject).map(s => s.concatTokens())).to.deep.equal(["mark"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["index", "idx"]);
});

it("READ LINE permits a field named INDEX", () => {
  const node = getStatements("READ LINE 1 FIELD VALUE mark index idx.")[0];
  expect(node.findDirectExpressions(Source).map(s => s.concatTokens())).to.deep.equal(["1"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["mark", "index", "idx"]);
});

it("READ LINE keeps a CAST selector separate from the output target", () => {
  const node = getStatements("READ LINE 1 FIELD VALUE CAST lcl( ref )->attr INTO out.")[0];
  expect(node.findDirectExpressions(ReadDataObject).map(s => s.getFirstToken().getStr())).to.deep.equal(["CAST"]);
  expect(node.findDirectExpressions(Target).map(t => t.concatTokens())).to.deep.equal(["out"]);
});
