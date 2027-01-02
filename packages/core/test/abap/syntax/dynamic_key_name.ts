import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
TYPES: BEGIN OF ty_chars,
         a TYPE c LENGTH 5,
         b TYPE c LENGTH 5,
       END OF ty_chars.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA w TYPE ty_row.
DATA name TYPE string.
DATA c10 TYPE c LENGTH 10.
DATA nn TYPE n LENGTH 5.
DATA d TYPE d.
DATA tt TYPE t.
DATA chars TYPE ty_chars.
DATA num TYPE i.
DATA p TYPE p LENGTH 5 DECIMALS 2.
DATA x TYPE xstring.
DATA ref TYPE REF TO string.
FIELD-SYMBOLS <c> TYPE csequence.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <i> TYPE i.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

// a dynamic key name, "USING KEY (name)" or "WITH KEY (name) COMPONENTS", is a character-like data object
describe("syntax, dynamic key name", () => {

  const positions = [
    "LOOP AT t INTO w USING KEY ($KEY). ENDLOOP.",
    "u = VALUE #( FOR a IN t USING KEY ($KEY) ( a ) ).",
    "u = VALUE #( FOR a IN t FROM 1 USING KEY ($KEY) ( a ) ).",
    "u = VALUE #( FOR GROUPS g OF a IN t USING KEY ($KEY) GROUP BY a-k ( k = g ) ).",
    "u = VALUE #( ( LINES OF t USING KEY ($KEY) ) ).",
    "READ TABLE t INTO w WITH KEY ($KEY) COMPONENTS k = 'a'.",
    "READ TABLE t INTO w WITH TABLE KEY ($KEY) COMPONENTS k = 'a'.",
    "READ TABLE t INTO w INDEX 1 USING KEY ($KEY).",
    "DELETE t USING KEY ($KEY) WHERE k = 'a'.",
    "DELETE t INDEX 1 USING KEY ($KEY).",
    "DELETE TABLE t WITH TABLE KEY ($KEY) COMPONENTS k = 'a'.",
    "DELETE ADJACENT DUPLICATES FROM t USING KEY ($KEY).",
    "INSERT LINES OF u USING KEY ($KEY) INTO TABLE t.",
    "MODIFY t FROM w INDEX 1 USING KEY ($KEY).",
    "MODIFY t FROM w USING KEY ($KEY) TRANSPORTING k WHERE k = 'a'.",
    "APPEND LINES OF u USING KEY ($KEY) TO t.",
  ];

  for (const position of positions) {
    const fine = position.replace("$KEY", "name");
    it("fine: " + fine, () => {
      expect(run(fine)).to.deep.equal([]);
    });

    const error = position.replace("$KEY", "num");
    it("error: " + error, () => {
      expect(run(error)).to.deep.equal(["\"num\" must be a character-like data object (data type C, N, D, T, or STRING)"]);
    });

    const unknown = position.replace("$KEY", "nokey");
    it("unknown: " + unknown, () => {
      expect(run(unknown)).to.deep.equal(["\"nokey\" not found, findTop"]);
    });
  }

  const fineNames = ["c10", "nn", "d", "tt", "chars", "<c>", "<any>", "ref->*", "'S'", "`S`"];
  for (const n of fineNames) {
    const abap = `LOOP AT t INTO w USING KEY (${n}). ENDLOOP.`;
    it("fine: " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const errorNames = ["p", "x", "ref", "<i>", "w"];
  for (const n of errorNames) {
    const abap = `LOOP AT t INTO w USING KEY (${n}). ENDLOOP.`;
    it("error: " + abap, () => {
      expect(run(abap)).to.deep.equal([`"${n}" must be a character-like data object (data type C, N, D, T, or STRING)`]);
    });
  }

  it("fine: a dynamic WHERE behind a dynamic key name in LOOP is read as before", () => {
    expect(run("DATA cond TYPE string.\nLOOP AT t INTO w USING KEY (name) WHERE (cond). ENDLOOP.")).to.deep.equal([]);
  });

  const unknownNames = [
    "DELETE t WHERE (nope).",
    "DELETE t USING KEY (nope) WHERE k = 'A'.",
    "DELETE ADJACENT DUPLICATES FROM t COMPARING (nope).",
    "MODIFY t FROM w TRANSPORTING k WHERE (nope).",
    "MODIFY t FROM w INDEX 1 TRANSPORTING (nope).",
    "READ TABLE t INTO w WITH KEY (nope) = 'A'.",
    "READ TABLE t INTO w INDEX 1 USING KEY (nope).",
    "READ TABLE t INTO w INDEX 1 COMPARING (nope).",
    "READ TABLE t INTO w INDEX 1 TRANSPORTING (nope).",
  ];
  for (const abap of unknownNames) {
    it("error, not found, reported once: " + abap, () => {
      expect(run(abap)).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

});
