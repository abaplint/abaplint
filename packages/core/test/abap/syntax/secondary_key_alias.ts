import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
DATA h TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY primary_key ALIAS pk COMPONENTS n k
  WITH NON-UNIQUE SORTED KEY s ALIAS other COMPONENTS k n
  WITH UNIQUE HASHED KEY u ALIAS uni COMPONENTS n.
DATA w TYPE ty_row.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax, alias of a table key", () => {

  const fine = [
    "READ TABLE h WITH KEY other COMPONENTS k = 'a' INTO w.",
    "READ TABLE h WITH TABLE KEY other COMPONENTS k = 'a' n = 1 INTO w.",
    "READ TABLE h WITH TABLE KEY pk COMPONENTS k = 'a' n = 1 INTO w.",
    "READ TABLE h INDEX 1 USING KEY other INTO w.",
    "READ TABLE h INDEX 1 USING KEY OTHER INTO w.",
    "LOOP AT h INTO w USING KEY other WHERE k = 'a'. ENDLOOP.",
    "LOOP AT h INTO w USING KEY s WHERE k = 'a'. ENDLOOP.",
  ];
  for (const f of fine) {
    it("fine: " + f, () => {
      expect(run(f)).to.deep.equal([]);
    });
  }

  const errors = [
    {abap: "READ TABLE h WITH TABLE KEY other COMPONENTS k = 'a' INTO w.",
      message: `Component "N" of key "OTHER" of table "H" is not specified or is incomplete`},
    {abap: "READ TABLE h WITH TABLE KEY pk COMPONENTS n = 1 INTO w.",
      message: `Component "K" of key "PK" of table "H" is not specified or is incomplete`},
    {abap: "READ TABLE h INDEX 1 USING KEY uni INTO w.",
      message: "INDEX on hashed table not possible"},
    {abap: "LOOP AT h INTO w USING KEY other WHERE n = 1. ENDLOOP.",
      message: "Loop, WHERE cannot be optimized for secondary key OTHER, key component K" +
        " needs a comparison with =, <, <=, >, >=, BETWEEN or IS INITIAL joined by AND"},
    {abap: "LOOP AT h INTO w USING KEY nope WHERE k = 'a'. ENDLOOP.",
      message: "Key nope not found in table type"},
  ];
  for (const e of errors) {
    it("error: " + e.abap, () => {
      expect(run(e.abap)).to.deep.equal([e.message]);
    });
  }

});
