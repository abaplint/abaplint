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
DATA al TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY primary_key ALIAS pk COMPONENTS k
  WITH NON-UNIQUE SORTED KEY kn ALIAS an COMPONENTS n.
DATA hd TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY k
  WITH NON-UNIQUE SORTED KEY kn COMPONENTS n WITH HEADER LINE.
DATA li TYPE STANDARD TABLE OF i WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY kl COMPONENTS table_line.
DATA ref TYPE REF TO ty_t.
TYPES: BEGIN OF ty_n,
         x TYPE i,
         y TYPE i,
       END OF ty_n.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 1,
         n TYPE ty_n,
       END OF ty_s.
TYPES: BEGIN OF ty_nested,
         k TYPE i,
         s TYPE ty_s,
       END OF ty_nested.
DATA st TYPE STANDARD TABLE OF ty_nested WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY ks COMPONENTS s
  WITH NON-UNIQUE SORTED KEY kn COMPONENTS s-n
  WITH NON-UNIQUE SORTED KEY ka COMPONENTS s-a
  WITH NON-UNIQUE SORTED KEY kl COMPONENTS table_line.
DATA ws TYPE ty_s.
DATA wst TYPE ty_nested.
TYPES BEGIN OF ty_group.
TYPES k TYPE i.
INCLUDE TYPE ty_n AS grp.
INCLUDE TYPE ty_n AS gr2 RENAMING WITH SUFFIX _2.
TYPES END OF ty_group.
DATA gt TYPE STANDARD TABLE OF ty_group WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY kg COMPONENTS grp
  WITH NON-UNIQUE SORTED KEY kx COMPONENTS x
  WITH NON-UNIQUE SORTED KEY k2 COMPONENTS x_2.
DATA wn TYPE ty_n.
DATA w TYPE ty_row.
DATA dyn TYPE string.
DATA r TYPE RANGE OF i.
FIELD-SYMBOLS <fs> TYPE ty_t.
`;

function run(abap: string): string[] {
  return runProgram(definitions + abap, [], Release.v816).map(i => i.getMessage());
}

describe("syntax, DELETE itab USING KEY ... WHERE", () => {

  const ok = [
    "DELETE t WHERE k = 'a'.",
    "DELETE t USING KEY kn WHERE n = 1.",
    "DELETE t USING KEY kn WHERE n EQ 1 AND k = 'a'.",
    "DELETE t USING KEY kn WHERE n > 1.",
    "DELETE t USING KEY kn WHERE NOT n <> 1.",
    "DELETE t USING KEY kn WHERE n BETWEEN 1 AND 2.",
    "DELETE t USING KEY kn WHERE n IS INITIAL.",
    "DELETE t USING KEY kn WHERE ( n = 1 ).",
    "DELETE t USING KEY kn WHERE n = 1 AND ( k = 'a' OR k = 'b' ).",
    "DELETE t USING KEY kn WHERE n = 1 AND ( n = 1 EQUIV k = 'a' ).",
    "DELETE t USING KEY kn FROM 1 TO 2 WHERE n = 1.",
    "DELETE t USING KEY kn WHERE (dyn).",
    "DELETE t USING KEY kh WHERE k = 'a'.",
    "DELETE t USING KEY primary_key WHERE k = 'a' OR n = 1.",
    "DELETE t USING KEY (dyn) WHERE k = 'a'.",
    "DELETE t USING KEY ('NOPE') WHERE k = 'a'.",
    "DELETE al USING KEY pk WHERE n = 1.",
    "DELETE al USING KEY an WHERE n = 1.",
    "DELETE hd USING KEY kn WHERE n = 1.",
    "DELETE li USING KEY kl WHERE table_line = 1.",
    "DELETE ref->* USING KEY kn WHERE n = 1.",
    "DELETE <fs> USING KEY kn WHERE n = 1.",
    // a structure stands for its elementary components
    "DELETE st USING KEY ks WHERE s = ws.",
    "DELETE st USING KEY ks WHERE s-a = 'x'.",
    "DELETE st USING KEY kn WHERE s-n-x = 1.",
    "DELETE st USING KEY ka WHERE s = ws.",
    "DELETE st USING KEY kn WHERE table_line = wst.",
    "DELETE st USING KEY kl WHERE k = 1.",
    "DELETE gt USING KEY kg WHERE x = 1.",
    "DELETE gt USING KEY kg WHERE grp-x = 1.",
    "DELETE gt USING KEY kx WHERE grp = wn.",
    "DELETE gt USING KEY k2 WHERE gr2 = wn.",
    "LOOP AT st INTO wst USING KEY ks WHERE s-a = 'x'.\nENDLOOP.",
    "READ TABLE st INTO wst USING KEY ks WHERE s-a = 'x'.",
    "LOOP AT t INTO w.\n  DELETE t USING KEY loop_key WHERE k = 'a' OR n = 1.\nENDLOOP.",
    "LOOP AT t INTO w USING KEY kn.\n  DELETE t USING KEY loop_key WHERE n = 1.\nENDLOOP.",
    "LOOP AT t INTO w USING KEY kn.\n  LOOP AT t INTO w USING KEY loop_key WHERE n = 1.\n  ENDLOOP.\nENDLOOP.",
    "LOOP AT t INTO w USING KEY kn.\n  READ TABLE t INTO w USING KEY loop_key WHERE n = 1.\nENDLOOP.",
  ];
  for (const abap of ok) {
    it(abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const errors: [string, string][] = [
    ["DELETE t USING KEY nope WHERE k = 'a'.", "Key nope not found"],
    ["DELETE t FROM 1 USING KEY nope WHERE n = 1.", "Key nope not found"],
    ["DELETE al USING KEY nope WHERE k = 'a'.", "Key nope not found"],
    ["DELETE ref->* USING KEY nope WHERE k = 'a'.", "Key nope not found"],
    ["DELETE <fs> USING KEY nope WHERE k = 'a'.", "Key nope not found"],
    ["DELETE t USING KEY kn WHERE k = 'a'.", "cannot be optimized"],
    ["DELETE t USING KEY kn FROM 1 WHERE k = 'a'.", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE n <> 1.", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE NOT n = 1.", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE n NOT BETWEEN 1 AND 2.", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE n IS NOT INITIAL.", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE n IN r.", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE ( n = 1 OR n = 2 ).", "cannot be optimized"],
    ["DELETE t USING KEY kn WHERE n = 1 OR k = 'a'.", "top-level OR not allowed"],
    ["DELETE t USING KEY kn WHERE n = 1 EQUIV k = 'a'.", "top-level EQUIV not allowed"],
    ["DELETE t USING KEY kh WHERE k = 'a' OR k = 'b'.", "top-level OR not allowed"],
    ["DELETE al USING KEY an WHERE k = 'a'.", "cannot be optimized"],
    ["DELETE hd USING KEY kn WHERE k = 'a'.", "cannot be optimized"],
    ["DELETE hd[] USING KEY kn WHERE k = 'a'.", "cannot be optimized"],
    ["DELETE t USING KEY loop_key WHERE n = 1.", "only possible inside a LOOP"],
    ["DELETE st USING KEY ks WHERE s-n-x = 1.", "cannot be optimized"],
    ["DELETE st USING KEY kn WHERE s-n-y = 1.", "cannot be optimized"],
    ["DELETE st USING KEY kl WHERE s = ws.", "cannot be optimized"],
    ["DELETE gt USING KEY kg WHERE y = 1.", "cannot be optimized"],
    ["DELETE gt USING KEY kg WHERE grp-y = 1.", "cannot be optimized"],
    ["DELETE gt USING KEY k2 WHERE grp = wn.", "cannot be optimized"],
    ["LOOP AT st INTO wst USING KEY ks WHERE s-n-x = 1.\nENDLOOP.", "cannot be optimized"],
    ["DELETE li USING KEY kl WHERE table_line <> 1.", "cannot be optimized"],
  ];
  for (const [abap, message] of errors) {
    it(abap + " gives an error", () => {
      const messages = run(abap);
      expect(messages.length).to.equal(1);
      expect(messages[0]).to.contain(message);
    });
  }

});
