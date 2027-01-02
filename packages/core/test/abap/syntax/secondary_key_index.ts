import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
DATA h TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY n
  WITH NON-UNIQUE SORTED KEY s COMPONENTS k
  WITH UNIQUE HASHED KEY u COMPONENTS k n.
DATA w TYPE ty_row.
DATA name TYPE string.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax, READ TABLE INDEX of a hashed table, USING KEY", () => {

  const fine = [
    "READ TABLE h INDEX 1 USING KEY s INTO w.",
    "READ TABLE h USING KEY s INDEX 1 INTO w.",
    "READ TABLE h INDEX 1 USING KEY (name) INTO w.",
  ];
  for (const f of fine) {
    it("fine: " + f, () => {
      expect(run(f)).to.deep.equal([]);
    });
  }

  const errors = [
    "READ TABLE h INDEX 1 INTO w.",
    "READ TABLE h INDEX 1 USING KEY primary_key INTO w.",
    "READ TABLE h INDEX 1 USING KEY u INTO w.",
    "READ TABLE h INDEX 1 USING KEY nope INTO w.",
  ];
  for (const e of errors) {
    it("error: " + e, () => {
      expect(run(e)).to.deep.equal(["INDEX on hashed table not possible"]);
    });
  }

});
