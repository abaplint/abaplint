import {expect} from "chai";
import {Release} from "../../../src/version";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY kn COMPONENTS n
  WITH UNIQUE HASHED KEY kh COMPONENTS k.
DATA t TYPE ty_t.
DATA so TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY n.
DATA li TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE ty_row.
DATA v TYPE i.
`;

function run(abap: string, release = Release.v816): string[] {
  const end = abap.startsWith("LOOP") ? "\nENDLOOP." : "";
  return runProgram(definitions + abap + end, [], release).map(i => i.getMessage());
}

describe("syntax, EQUIV in WHERE of an internal table", () => {

  const ok = [
    "LOOP AT t INTO w WHERE n = 1 EQUIV k = 'a'.",
    "LOOP AT t INTO w WHERE n = 1 EQUIV k = 'a' AND n = 2 OR n = 3.",
    "LOOP AT t INTO w WHERE n = 1 AND k = 'b' EQUIV k = 'a'.",
    "LOOP AT t INTO w WHERE NOT n = 1 EQUIV NOT k = 'a'.",
    "LOOP AT t INTO w WHERE n = 1 AND ( n = 2 EQUIV k = 'a' ).",
    "LOOP AT t INTO w WHERE NOT ( n = 2 EQUIV k = 'a' ).",
    "LOOP AT t INTO w WHERE n = 1 EQUIV ( n = 2 EQUIV k = 'a' ).",
    "LOOP AT t INTO w WHERE n BETWEEN 1 AND 2 EQUIV k IS INITIAL.",
    "LOOP AT li INTO v WHERE table_line = 1 EQUIV table_line > 0.",
    "LOOP AT so INTO w WHERE n = 1 EQUIV k = 'a'.",
    "LOOP AT t INTO w USING KEY primary_key WHERE n = 1 EQUIV k = 'a'.",
    "LOOP AT t INTO w USING KEY kn WHERE n = 1 AND ( n = 2 EQUIV k = 'a' ).",
    "LOOP AT t INTO w USING KEY kh WHERE k = 'a' AND ( n = 1 EQUIV n = 2 ).",
    "READ TABLE t INTO w WHERE n = 1 EQUIV k = 'a'.",
    "DELETE t WHERE n = 1 EQUIV k = 'a'.",
    "MODIFY t FROM w TRANSPORTING n WHERE n = 1 EQUIV k = 'a'.",
    "DATA(u) = VALUE ty_t( FOR r IN t WHERE ( n = 1 EQUIV k = 'a' ) ( r ) ).",
    "DATA(u) = REDUCE i( INIT x = 0 FOR r IN t WHERE ( n = 1 EQUIV k = 'a' ) NEXT x = x + 1 ).",
  ];
  for (const abap of ok) {
    it(abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const errors: [string, string][] = [
    ["LOOP AT t INTO w WHERE n = 1 EQUIV zz = 'a'.", "zz"],
    ["LOOP AT t INTO w USING KEY kn WHERE n = 1 EQUIV k = 'a'.", "top-level EQUIV not allowed"],
    ["LOOP AT t INTO w USING KEY kn WHERE n = 1 AND n = 1 EQUIV k = 'a'.", "top-level EQUIV not allowed"],
    ["LOOP AT t INTO w USING KEY kh WHERE k = 'a' EQUIV n = 1.", "top-level EQUIV not allowed"],
    ["LOOP AT t INTO w USING KEY kn WHERE ( n = 1 EQUIV k = 'a' ).", "cannot be optimized"],
    ["LOOP AT t INTO w USING KEY kn WHERE k = 'a' AND ( n = 1 EQUIV k = 'a' ).", "cannot be optimized"],
    ["LOOP AT t INTO w USING KEY kn WHERE NOT ( n <> 1 EQUIV k = 'a' ).", "cannot be optimized"],
    ["READ TABLE t INTO w USING KEY kn WHERE n = 1 EQUIV k = 'a'.", "top-level EQUIV not allowed"],
    ["DATA(u) = FILTER #( so WHERE n = 1 EQUIV n = 2 ).", "only comparisons joined by AND"],
    ["DATA(u) = FILTER #( so IN so WHERE n = n EQUIV n = n ).", "only comparisons joined by AND"],
  ];
  for (const [abap, message] of errors) {
    it(abap + " gives an error", () => {
      const messages = run(abap);
      expect(messages.length).to.equal(1);
      expect(messages[0]).to.contain(message);
    });
  }

});
