import {expect} from "chai";
import {Release} from "../../../src/version";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
         s TYPE string,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY kn COMPONENTS n
  WITH UNIQUE HASHED KEY kh COMPONENTS k.
DATA h TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY k.
DATA li TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA hd TYPE STANDARD TABLE OF ty_row WITH HEADER LINE.
DATA w TYPE ty_row.
DATA v TYPE i.
DATA name TYPE string.
FIELD-SYMBOLS <w> TYPE ty_row.
`;

function run(abap: string): string[] {
  return runProgram(definitions + abap, [], Release.v816).map(i => i.getMessage());
}

describe("syntax, READ TABLE WHERE", () => {

  const ok = [
    "READ TABLE t INTO w WHERE n > 1.",
    "READ TABLE t INTO w USING KEY kn WHERE n = 2.",
    "READ TABLE t USING KEY kn INTO w WHERE n = 2.",
    "READ TABLE t ASSIGNING <w> WHERE k = 'b' AND n = 2.",
    "READ TABLE t REFERENCE INTO DATA(r) WHERE n = 1.\nWRITE r->n.",
    "READ TABLE t INTO DATA(i) WHERE n = 1.\nWRITE i-n.",
    "READ TABLE t ASSIGNING FIELD-SYMBOL(<i>) WHERE n = 1.\nWRITE <i>-n.",
    "READ TABLE t TRANSPORTING NO FIELDS WHERE k = 'a'.",
    "READ TABLE t ASSIGNING <w> CASTING WHERE n = 1.",
    "READ TABLE t ASSIGNING <w> ELSE UNASSIGN WHERE n = 1.",
    "READ TABLE t INTO w USING KEY kn WHERE n > 1.",
    "READ TABLE t INTO w USING KEY kn WHERE n = 1 AND ( k = 'a' OR k = 'b' ).",
    "READ TABLE t INTO w USING KEY kh WHERE k = 'a'.",
    "READ TABLE t INTO w USING KEY primary_key WHERE k = 'a'.",
    "READ TABLE t INTO w USING KEY (name) WHERE n = 1.",
    "READ TABLE t INTO w WHERE (name).",
    "READ TABLE t INTO w WHERE ('N = 1').",
    "READ TABLE t INTO w WHERE n = v + 1.",
    "READ TABLE t INTO w WHERE k CP 'a*' OR s CS 'b'.",
    "READ TABLE t INTO w WHERE k+0(1) = 'a'.",
    "READ TABLE h INTO w WHERE n = 1.",
    "READ TABLE li INTO DATA(j) WHERE table_line = 1.",
    "READ TABLE li TRANSPORTING NO FIELDS WHERE table_line > 1 AND table_line < 9.",
    "READ TABLE hd INTO hd WHERE n = 1.",
    "READ TABLE VALUE #( BASE t ( n = 1 ) ) INTO w WHERE n = 1.",
  ];
  for (const abap of ok) {
    it("ok, " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const errors: {abap: string, expected: string}[] = [
    {abap: "READ TABLE t INTO w WHERE nope = 1.", expected: "nope"},
    {abap: "READ TABLE t INTO w WHERE v = 1.", expected: "v"},
    {abap: "READ TABLE t INTO w WHERE n = undefd.", expected: "undefd"},
    {abap: "READ TABLE t INTO w WHERE (undefd).", expected: "undefd"},
    {abap: "READ TABLE t INTO w WHERE s+1(1) = 'a'.", expected: "Offsets or lengths cannot be specified"},
    {abap: "READ TABLE t INTO v WHERE n = 1.", expected: "Incompatible types"},
    {abap: "READ TABLE v INTO w WHERE n = 1.", expected: "not a table type"},
    {abap: "READ TABLE t INTO w USING KEY nope WHERE n = 1.", expected: "Key nope not found in table type"},
    {abap: "READ TABLE t INTO w USING KEY kn WHERE k = 'a'.", expected: "READ TABLE, WHERE cannot be optimized for secondary key KN"},
    {abap: "READ TABLE t INTO w USING KEY kn WHERE NOT n = 1.", expected: "READ TABLE, WHERE cannot be optimized for secondary key KN"},
    {abap: "READ TABLE t INTO w USING KEY kn WHERE n = 1 OR n = 2.", expected: "READ TABLE, secondary key requires an optimizable WHERE"},
  ];
  for (const {abap, expected} of errors) {
    it("error, " + abap, () => {
      const issues = run(abap);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain(expected);
    });
  }

});
