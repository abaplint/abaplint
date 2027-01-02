import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

const DECLARATIONS = `REPORT zfoo.
TYPES: BEGIN OF ti, a TYPE c LENGTH 1, b TYPE c LENGTH 1, END OF ti.
TYPES: BEGIN OF ts, x TYPE c LENGTH 1, y TYPE c LENGTH 1, END OF ts.
TYPES: BEGIN OF tx, n1 TYPE i, c2 TYPE c LENGTH 2, END OF tx.
TYPES BEGIN OF tn.
INCLUDE TYPE ti AS n RENAMING WITH SUFFIX _1.
TYPES c TYPE c LENGTH 1.
TYPES END OF tn.
TYPES BEGIN OF tm.
INCLUDE TYPE ti AS n.
TYPES c TYPE c LENGTH 1.
TYPES END OF tm.
TYPES BEGIN OF r1.
INCLUDE TYPE ti AS g.
TYPES d TYPE c LENGTH 1.
TYPES END OF r1.
TYPES BEGIN OF r2.
INCLUDE TYPE ti AS g RENAMING WITH SUFFIX _s.
TYPES d TYPE c LENGTH 1.
TYPES END OF r2.
TYPES BEGIN OF r3.
INCLUDE TYPE tn AS g RENAMING WITH SUFFIX _2.
TYPES d TYPE c LENGTH 1.
TYPES END OF r3.
TYPES BEGIN OF r4.
INCLUDE TYPE ti AS g.
TYPES s TYPE ts.
TYPES d TYPE c LENGTH 1.
TYPES END OF r4.
TYPES BEGIN OF r5.
TYPES s TYPE tm.
TYPES d TYPE c LENGTH 1.
TYPES END OF r5.
TYPES BEGIN OF r7.
INCLUDE TYPE tx AS g.
TYPES d TYPE c LENGTH 1.
TYPES END OF r7.
TYPES BEGIN OF rv.
INCLUDE TYPE ti AS g.
TYPES s TYPE cl_void=>ty.
TYPES END OF rv.
TYPES BEGIN OF rd.
INCLUDE TYPE zouter AS g.
TYPES d TYPE c LENGTH 1.
TYPES END OF rd.
DATA: v TYPE r1, vi TYPE ti, vn TYPE tn, vs TYPE ts, void TYPE cl_void=>ty.
DATA h1 TYPE HASHED TABLE OF r1 WITH UNIQUE KEY g.
DATA s1 TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY g.
DATA h2 TYPE HASHED TABLE OF r2 WITH UNIQUE KEY g.
DATA s2 TYPE SORTED TABLE OF r2 WITH NON-UNIQUE KEY g.
DATA h3 TYPE HASHED TABLE OF r3 WITH UNIQUE KEY g.
DATA s3 TYPE SORTED TABLE OF r3 WITH NON-UNIQUE KEY g.
DATA n3 TYPE HASHED TABLE OF r3 WITH UNIQUE KEY n_2.
DATA h4 TYPE HASHED TABLE OF r4 WITH UNIQUE KEY g s.
DATA s4 TYPE SORTED TABLE OF r4 WITH NON-UNIQUE KEY d g s.
DATA h5 TYPE HASHED TABLE OF r5 WITH UNIQUE KEY s.
DATA h7 TYPE HASHED TABLE OF r7 WITH UNIQUE KEY g.
DATA s7 TYPE SORTED TABLE OF r7 WITH NON-UNIQUE KEY g.
DATA hv TYPE HASHED TABLE OF rv WITH UNIQUE KEY g s.
DATA hd TYPE HASHED TABLE OF rd WITH UNIQUE KEY g.
DATA hz TYPE HASHED TABLE OF zouter WITH UNIQUE KEY gi.
DATA a1 TYPE HASHED TABLE OF r1 WITH UNIQUE KEY a b.
DATA b1 TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY b a.
DATA g1 TYPE HASHED TABLE OF r1 WITH UNIQUE KEY g-a g-b.
DATA gd TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY g d.
DATA k1 TYPE STANDARD TABLE OF r1 WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY k COMPONENTS g WITH UNIQUE HASHED KEY kh COMPONENTS g.
DATA t1 TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY table_line.
DATA th TYPE HASHED TABLE OF r1 WITH UNIQUE KEY table_line.
DATA t4 TYPE SORTED TABLE OF r4 WITH NON-UNIQUE KEY table_line.
DATA ti1 TYPE SORTED TABLE OF ti WITH NON-UNIQUE KEY table_line.
DATA e1 TYPE STANDARD TABLE OF r1 WITH EMPTY KEY.
DATA e2 TYPE STANDARD TABLE OF r2 WITH EMPTY KEY.
DATA e7 TYPE STANDARD TABLE OF r7 WITH EMPTY KEY.
`;

function tabl(name: string, fields: string): MemoryFile {
  return new MemoryFile(name + ".tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V><TABNAME>${name.toUpperCase()}</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>INTTAB</TABCLASS></DD02V>
   <DD03P_TABLE>${fields}</DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);
}

function char(name: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME><DATATYPE>CHAR</DATATYPE><LENG>000001</LENG></DD03P>`;
}

const INCLUDE = `<DD03P><FIELDNAME>.INCLUDE</FIELDNAME><PRECFIELD>ZINNER</PRECFIELD>
  <GROUPNAME>GI</GROUPNAME><COMPTYPE>S</COMPTYPE></DD03P>`;

function run(filter: string): string[] {
  const reg = new Registry().addFiles([
    tabl("zinner", char("P") + char("Q")),
    tabl("zouter", char("O") + INCLUDE),
    new MemoryFile("zfoo.prog.abap", DECLARATIONS + `DATA(res) = FILTER #( ${filter} ).`),
  ]).parse();
  return reg.findIssues().filter(i => ["parser_error", "check_syntax", "unknown_types"].includes(i.getKey())).map(i => i.getMessage());
}

describe("syntax, FILTER, the group of an include in the key", () => {
  const valid = [
    // a hashed key in full, by the components, by the group, or a mix of both
    `h1 WHERE a = 'A' AND b = 'B'`,
    `h1 WHERE b = 'B' AND a = 'A'`,
    `h1 WHERE g = vi`,
    `h1 WHERE g-a = 'A' AND g-b = 'B'`,
    `h1 WHERE a = 'A' AND g-b = 'B'`,
    `h1 WHERE a IS INITIAL AND b = 'B'`,
    `h1 EXCEPT WHERE a = 'A' AND b = 'B'`,
    // a sorted key from its first component on
    `s1 WHERE a = 'A'`,
    `s1 WHERE a > 'A'`,
    `s1 WHERE g-a >= 'A'`,
    `s1 WHERE b < 'A' AND a <> 'B'`,
    `s1 WHERE g > vi`,
    `s1 WHERE a IS NOT INITIAL`,
    `s1 EXCEPT WHERE a = 'A'`,
    // with a suffix
    `h2 WHERE a_s = 'A' AND b_s = 'B'`,
    `h2 WHERE g-a = 'A' AND b_s = 'B'`,
    `h2 WHERE g-a = 'A' AND g-b = 'B'`,
    `s2 WHERE a_s = 'A'`,
    `s2 WHERE g-a = 'A'`,
    // a group in a group, both with a suffix
    `h3 WHERE a_1_2 = 'A' AND b_1_2 = 'B' AND c_2 = 'C'`,
    `h3 WHERE n_2 = vi AND c_2 = 'C'`,
    `h3 WHERE g-n = vi AND c_2 = 'C'`,
    `h3 WHERE g-n-a = 'A' AND g-b_1 = 'B' AND g-c = 'C'`,
    `h3 WHERE g = vn`,
    `h3 WHERE n_2-a = 'A' AND n_2-b = 'B' AND c_2 = 'C'`,
    `s3 WHERE a_1_2 = 'A'`,
    `s3 WHERE n_2 = vi`,
    `n3 WHERE a_1_2 = 'A' AND b_1_2 = 'B'`,
    `n3 WHERE g-n = vi`,
    // next to other components, and in a substructure
    `h4 WHERE a = 'A' AND b = 'B' AND s = vs`,
    `h4 WHERE a = 'A' AND b = 'B' AND s-x = 'X' AND s-y = 'Y'`,
    `h4 WHERE g = vi AND s-x = 'X' AND s-y = 'Y'`,
    `s4 WHERE d = 'D' AND a = 'A'`,
    `s4 WHERE d = 'D' AND a = 'A' AND b = 'B' AND s-x = 'X'`,
    `h5 WHERE s-a = 'A' AND s-b = 'B' AND s-c = 'C'`,
    `h5 WHERE s-n = vi AND s-c = 'C'`,
    `h5 WHERE s-n-a = 'A' AND s-b = 'B' AND s-c = 'C'`,
    `gd WHERE a = 'A' AND b = 'B' AND d = 'D'`,
    // the components are in the key, the group is in the condition
    `a1 WHERE g = vi`,
    `a1 WHERE g-a = 'A' AND b = 'B'`,
    `b1 WHERE g = vi`,
    `b1 WHERE g-b = 'B'`,
    `g1 WHERE a = 'A' AND b = 'B'`,
    `g1 WHERE g = vi`,
    // secondary keys
    `k1 USING KEY k WHERE a = 'A'`,
    `k1 USING KEY kh WHERE a = 'A' AND b = 'B'`,
    `k1 EXCEPT USING KEY k WHERE a = 'A'`,
    `k1 USING KEY k EXCEPT WHERE a = 'A'`,
    // the key of a filter table
    `e1 IN h1 WHERE a = a AND b = b`,
    `e1 IN h1 WHERE a = g-a AND b = b`,
    `e1 IN h1 WHERE g-a = a AND g-b = b`,
    `e1 IN h1 WHERE g = g`,
    `e1 IN s1 WHERE d = a`,
    `e1 IN s1 WHERE d = g-a`,
    `e1 IN h2 WHERE a = a_s AND b = b_s`,
    `e1 IN h2 WHERE a = g-a AND b = b_s`,
    `e2 IN h1 WHERE a_s = a AND b_s = b`,
    `e7 IN h7 WHERE n1 = n1 AND c2 = c2`,
    `e1 EXCEPT IN h1 WHERE a = a AND b = b`,
    `e1 IN k1 USING KEY k WHERE d = a`,
    `e1 IN k1 USING KEY kh WHERE a = a AND b = b`,
    `k1 USING KEY k IN e1 WHERE a = d`,
    `k1 USING KEY kh IN e1 WHERE a = d AND b = d`,
    // table_line stands for all components
    `t1 WHERE a = 'A'`,
    `t1 WHERE g = vi`,
    `t1 WHERE a = 'A' AND b = 'B' AND d = 'D'`,
    `th WHERE g = vi AND d = 'D'`,
    `t4 WHERE a = 'A' AND b = 'B' AND s-x = 'X'`,
    `e1 IN t1 WHERE a = a`,
    `e1 IN ti1 WHERE g = table_line`,
    `e1 IN th WHERE table_line = table_line`,
    // types of the components
    `s7 WHERE n1 = 1`,
    `h7 WHERE n1 = 1 AND c2 = 'AB'`,
    // a component that is not known
    `hv WHERE a = 'A' AND b = 'B' AND s = void`,
    `hv WHERE a = 'A' AND b = 'B' AND s-x = 'X' AND s-y = 'Y'`,
    // groups of dictionary structures
    `hd WHERE o = 'O' AND p = 'P' AND q = 'Q'`,
    `hd WHERE g-o = 'O' AND gi-p = 'P' AND g-gi-q = 'Q'`,
    `hz WHERE p = 'P' AND q = 'Q'`,
  ];
  for (const filter of valid) {
    it("valid: " + filter, () => {
      expect(run(filter)).to.deep.equal([]);
    });
  }

  const invalid: [string, string][] = [
    [`h1 WHERE a = 'A'`, `component "b" of key`],
    [`h1 WHERE g-a = 'A'`, `component "b" of key`],
    [`h1 EXCEPT WHERE a = 'A'`, `component "b" of key`],
    [`h1 WHERE d = 'A'`, `"d" is not a component of key`],
    [`h1 WHERE a = 'A' AND b = 'B' AND d = 'D'`, `"d" is not a component of key`],
    [`h1 WHERE a > 'A' AND b = 'B'`, `only possible with =`],
    [`h1 WHERE g = vi AND a = 'A'`, `"a" is specified twice`],
    [`h1 WHERE a = 'A' AND g = vi`, `"g" is specified twice`],
    [`s1 WHERE a = 'A' AND g-a = 'A'`, `"g-a" is specified twice`],
    [`s1 WHERE b = 'A'`, `component "a" of key`],
    [`s1 WHERE g-b = 'A'`, `component "a" of key`],
    [`s1 WHERE d = 'A'`, `"d" is not a component of key`],
    [`s1 WHERE a = 'AB'`, `is not compatible`],
    [`h2 WHERE a_s = 'A'`, `component "b_s" of key`],
    [`h2 WHERE a_s = 'A' AND g-a = 'B'`, `"g-a" is specified twice`],
    [`s2 WHERE b_s = 'A'`, `component "a_s" of key`],
    [`h3 WHERE a_1_2 = 'A' AND b_1_2 = 'B'`, `component "c_2" of key`],
    [`h3 WHERE n_2 = vi AND a_1_2 = 'A' AND c_2 = 'C'`, `"a_1_2" is specified twice`],
    [`s3 WHERE c_2 = 'A'`, `component "a_1_2" of key`],
    [`n3 WHERE a_1_2 = 'A' AND b_1_2 = 'B' AND c_2 = 'C'`, `"c_2" is not a component of key`],
    [`h4 WHERE a = 'A' AND b = 'B'`, `component "s-x" of key`],
    [`h4 WHERE a = 'A' AND b = 'B' AND s-x = 'X'`, `component "s-y" of key`],
    [`s4 WHERE a = 'A'`, `component "d" of key`],
    [`s4 WHERE d = 'D' AND b = 'A'`, `component "a" of key`],
    [`s4 WHERE d = 'D' AND a = 'A' AND s-x = 'X'`, `component "b" of key`],
    [`h5 WHERE s-n = vi AND s-a = 'A' AND s-c = 'C'`, `"s-a" is specified twice`],
    [`h5 WHERE s-n = vi`, `component "s-c" of key`],
    [`b1 WHERE g-a = 'B'`, `component "b" of key`],
    [`g1 WHERE a = 'A'`, `component "b" of key`],
    [`gd WHERE a = 'A' AND d = 'D'`, `component "b" of key`],
    [`k1 USING KEY k WHERE b = 'A'`, `component "a" of key`],
    [`k1 USING KEY kh WHERE a = 'A'`, `component "b" of key`],
    [`e1 IN h1 WHERE a = a`, `component "b" of key`],
    [`e1 IN h1 WHERE a = a AND d = a AND b = b`, `"a" is specified twice`],
    [`e1 IN s1 WHERE d = b`, `component "a" of key`],
    [`e1 IN s1 WHERE d = d`, `"d" is not a component of key`],
    [`e1 IN h2 WHERE a = a_s`, `component "b_s" of key`],
    [`e1 IN k1 USING KEY k WHERE d = b`, `component "a" of key`],
    [`k1 USING KEY kh IN e1 WHERE a = d`, `component "b" of key`],
    [`e7 IN s7 WHERE c2 = n1`, `is not compatible`],
    [`s7 WHERE c2 = 'AB'`, `component "n1" of key`],
    [`t1 WHERE b = 'A'`, `component "a" of key`],
    [`th WHERE a = 'A' AND b = 'B'`, `component "d" of key`],
    [`t4 WHERE s = vs`, `component "a" of key`],
    [`t1 WHERE table_line = v`, `table_line of a structured line`],
    [`ti1 WHERE table_line = vi`, `table_line of a structured line`],
    [`hd WHERE o = 'O' AND p = 'P'`, `component "q" of key`],
    [`hz WHERE p = 'P'`, `component "q" of key`],
  ];
  for (const [filter, message] of invalid) {
    it("not possible: " + filter, () => {
      const issues = run(filter);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("FILTER, ").and.to.contain(message);
    });
  }
});
