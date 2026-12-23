import {expect} from "chai";
import {runProgram} from "./syntax";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         field TYPE c LENGTH 1,
       END OF ty_row.
DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA row TYPE ty_row.
DATA name TYPE string.
DATA int TYPE i.
DATA ref TYPE REF TO ty_row.
FIELD-SYMBOLS <any> TYPE any.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, names in parentheses", () => {

  const positions = [
    "PERFORM ($NAME) IN PROGRAM zprog.",
    "PERFORM ('FOO') IN PROGRAM ($NAME).",
    "IMPORT ($NAME) FROM MEMORY ID 'X'.",
    "EXPORT ($NAME) TO MEMORY ID 'X'.",
    "ASSIGN row-($NAME) TO <any>.",
    "ASSIGN row TO <any> CASTING TYPE ($NAME).",
    "ASSIGN row TO <any> CASTING LIKE ($NAME).",
    "WRITE row-($NAME).",
    "row-($NAME) = 'A'.",
    "tab[ 1 ]-($NAME) = 'A'.",
    "ref->($NAME) = 'A'.",
  ];
  for (const position of positions) {
    const fine = position.replace("$NAME", "name");
    it("fine: " + fine, () => {
      expect(run(fine)).to.deep.equal([]);
    });

    const unknown = position.replace("$NAME", "nope");
    it("unknown, reported once: " + unknown, () => {
      expect(run(unknown)).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

  it("fine: the type of a dynamic component is not the type of the structure", () => {
    expect(run("int = row-(name) + 1.")).to.deep.equal([]);
    expect(run("int = row-('FIELD') + 1.")).to.deep.equal([]);
    expect(run("row-('FIELD') = 1.")).to.deep.equal([]);
    expect(run("row-(int) = 1.")).to.deep.equal([]);
  });

});
