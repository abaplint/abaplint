import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const run = (statement: string) => runProgram(`REPORT zfoobar.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES: BEGIN OF ENUM sn STRUCTURE es, x1, x2, END OF ENUM sn STRUCTURE es.
CONSTANTS k TYPE i VALUE 2.
DATA v TYPE i.
FORM f.
  ${statement}
ENDFORM.`).map(i => i.getMessage());

describe("syntax, VALUE of STATICS", () => {
  for (const fine of [
    "STATICS a TYPE i VALUE k.",
    "STATICS a TYPE i VALUE 2.",
    "STATICS a TYPE i VALUE IS INITIAL.",
    "STATICS a TYPE i.",
    "STATICS a TYPE en VALUE e2.",
    "STATICS a TYPE sn VALUE es-x2.",
    "STATICS a TYPE c LENGTH 1 VALUE 'A'.",
    "STATICS a TYPE STANDARD TABLE OF i WITH EMPTY KEY.",
  ]) {
    it("fine, " + fine, () => {
      expect(run(fine)).to.deep.equal([]);
    });
  }
  for (const error of [
    "STATICS a TYPE i VALUE v.",
    "STATICS a TYPE i VALUE nope.",
    "STATICS a TYPE i VALUE sy-datum.",
    "STATICS a TYPE i VALUE e1.",
    "STATICS a TYPE en VALUE 1.",
  ]) {
    it("error, " + error, () => {
      expect(run(error).length).to.equal(1);
    });
  }
});
