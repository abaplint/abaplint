import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runMulti} from "./_syntax_utils";

function program(filter: string): string {
  return `REPORT zfoo.
TYPES: BEGIN OF ty_row,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
       END OF ty_row.
TYPES: BEGIN OF ty_by,
         x TYPE c LENGTH 1,
       END OF ty_by.
DATA sk TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS b.
DATA so TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY b.
DATA ws TYPE SORTED TABLE OF ty_by WITH NON-UNIQUE KEY x WITH NON-UNIQUE SORTED KEY k COMPONENTS x.
DATA we TYPE STANDARD TABLE OF ty_by WITH EMPTY KEY.

START-OF-SELECTION.
  DATA(res) = FILTER #( ${filter} ).`;
}

function run(filter: string): string[] {
  return runMulti([{filename: "zfoo.prog.abap", contents: program(filter)}]).map(i => i.getMessage());
}

function unknownStatements(filter: string): number {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", program(filter))).parse();
  const file = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0];
  return file.getStatements().filter(s => s.get() instanceof Unknown).length;
}

describe("syntax, FILTER, USING KEY behind EXCEPT", () => {
  const valid = [
    "sk USING KEY s EXCEPT IN we WHERE b = x",
    "sk USING KEY s IN we WHERE b = x",
    "sk EXCEPT IN ws WHERE b = x",
    "sk EXCEPT IN ws USING KEY k WHERE b = x",
    "sk EXCEPT IN ws USING KEY primary_key WHERE b = x",
    "sk EXCEPT USING KEY s WHERE b = 'x'",
    "sk USING KEY s EXCEPT WHERE b = 'x'",
    "sk USING KEY s WHERE b = 'x'",
    "so EXCEPT USING KEY primary_key WHERE b = 'x'",
    "so EXCEPT WHERE b = 'x'",
  ];
  for (const filter of valid) {
    it("valid: " + filter, () => {
      expect(unknownStatements(filter)).to.equal(0);
      expect(run(filter)).to.deep.equal([]);
    });
  }

  // USING KEY for the table to be filtered is expected in front of EXCEPT when there is a filter table
  const invalid = [
    "sk EXCEPT USING KEY s IN ws WHERE b = x",
    "sk EXCEPT USING KEY s IN we WHERE b = x",
    "so EXCEPT USING KEY primary_key IN ws WHERE b = x",
    "so EXCEPT USING KEY primary_key IN ws USING KEY k WHERE b = x",
    "sk USING KEY s EXCEPT USING KEY s IN ws WHERE b = x",
  ];
  for (const filter of invalid) {
    it("does not parse: " + filter, () => {
      expect(unknownStatements(filter)).to.equal(1);
    });
  }
});
