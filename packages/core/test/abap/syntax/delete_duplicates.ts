import {expect} from "chai";
import {Release} from "../../../src/version";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_row,
         a TYPE i,
         b TYPE c LENGTH 3,
       END OF ty_row.
DATA std TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY a
  WITH NON-UNIQUE SORTED KEY sk COMPONENTS b.
DATA hash TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY a.
FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
`;

function run(abap: string, release = Release.Newest): string[] {
  return runProgram(definitions + abap, [], release).map(i => i.getMessage());
}

describe("syntax, DELETE DUPLICATES FROM itab", () => {

  for (const abap of [
    "DELETE DUPLICATES FROM std.",
    "DELETE DUPLICATES FROM std COMPARING ALL FIELDS.",
    "DELETE DUPLICATES FROM std COMPARING a b.",
    "DELETE DUPLICATES FROM std USING KEY sk.",
    "DELETE DUPLICATES FROM std USING KEY sk COMPARING b.",
    "DELETE DUPLICATES FROM hash COMPARING b.",
    "DELETE DUPLICATES FROM <tab>.",
    "DELETE ADJACENT DUPLICATES FROM hash COMPARING b.",
  ]) {
    it("ok, " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  it("the table is not found", () => {
    expect(run("DELETE DUPLICATES FROM missing.")).to.deep.equal([`"missing" not found, Target`]);
  });

  it("an internal table named duplicates, before the statement exists", () => {
    const abap = `DATA duplicates LIKE std.\nDATA idx TYPE i.\nDELETE duplicates FROM idx.`;
    expect(run(abap, Release.v816)).to.deep.equal([]);
  });

  it("an internal table named duplicates, with other additions", () => {
    const abap = `DATA duplicates LIKE std.\nDATA idx TYPE i.\nDELETE duplicates FROM idx TO 5.\nDELETE duplicates WHERE a = 1.`;
    expect(run(abap)).to.deep.equal([]);
  });

});
