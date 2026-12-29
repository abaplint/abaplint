import {expect} from "chai";
import {runProgram} from "./syntax";

const definitions = `
INTERFACE lif.
  CONSTANTS ic TYPE i VALUE 2.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    CONSTANTS c TYPE i VALUE 2.
    CLASS-DATA sv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
ENDCLASS.
CONSTANTS k2 TYPE i VALUE 2.
CONSTANTS: BEGIN OF ks,
             l TYPE i VALUE 2,
           END OF ks.
TYPES ty_h TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 2,
         b TYPE c LENGTH 2,
       END OF ty_s.
TYPES ty_ts TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
TYPES: BEGIN OF ty_row,
         k   TYPE c LENGTH 2,
         n   TYPE i,
         s   TYPE ty_s,
         x   TYPE ty_s,
         c4  TYPE c LENGTH 4,
         str TYPE string,
         xs  TYPE xstring,
         h   TYPE ty_h,
         tab TYPE ty_ts,
         r   TYPE REF TO ty_s,
         o   TYPE REF TO lcl,
         v   TYPE zvoid_type,
       END OF ty_row.
TYPES BEGIN OF ty_g.
INCLUDE TYPE ty_s AS g.
TYPES k TYPE c LENGTH 2.
TYPES END OF ty_g.
TYPES ty_t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
TYPES ty_w TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY k.
TYPES ty_generic TYPE SORTED TABLE OF ty_row.
DATA t TYPE ty_t.
DATA hd TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY k WITH HEADER LINE.
DATA std TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY k.
DATA w TYPE ty_w.
DATA wa TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY primary_key ALIAS pa COMPONENTS k.
DATA w2 TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY k n.
DATA h2 TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY k n.
DATA wn TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY n.
DATA wstr TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY str.
DATA wxs TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY xs.
DATA wv TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY v.
DATA ws TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY s.
DATA wsa TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY s-a s-b.
DATA wline TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY table_line.
DATA wint TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line.
DATA wg TYPE SORTED TABLE OF ty_g WITH UNIQUE KEY g.
DATA wgab TYPE SORTED TABLE OF ty_g WITH UNIQUE KEY a b.
DATA wsec TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY sk COMPONENTS k n
  WITH UNIQUE HASHED KEY hk ALIAS ha COMPONENTS k.
DATA wbody LIKE w[].
DATA whead TYPE ty_w WITH HEADER LINE.
DATA wr TYPE REF TO ty_w.
DATA dr TYPE REF TO data.
DATA st TYPE ty_row.
DATA c2 TYPE c LENGTH 2.
DATA len TYPE i.
DATA oref TYPE REF TO lcl.
DATA voidtab TYPE zvoid_type.
DATA voidrows TYPE SORTED TABLE OF zvoid_type WITH UNIQUE KEY k.
FIELD-SYMBOLS <st> TYPE STANDARD TABLE.
FIELD-SYMBOLS <sorted> TYPE SORTED TABLE.
FIELD-SYMBOLS <any> TYPE ANY TABLE.
FIELD-SYMBOLS <generic> TYPE ty_generic.
FIELD-SYMBOLS <a> TYPE any.

START-OF-SELECTION.
  `;

function run(abap: string): string[] {
  const code = definitions + abap.replace("= #(", "= CORRESPONDING #(") + ".";
  return runProgram(code, [], undefined, "^(Z(?!VOID)|LCL)").map(i => i.getMessage());
}

function valid(statements: string[]) {
  for (const abap of statements) {
    it(abap + " is fine", () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }
}

function invalid(statements: [string, string][]) {
  for (const [abap, message] of statements) {
    it(abap + " gives an error", () => {
      const messages = run(abap);
      expect(messages.length).to.equal(1);
      expect(messages[0]).to.contain(message);
    });
  }
}

describe("syntax, CORRESPONDING ... FROM lookup_tab USING, components", () => {
  valid([
    "t = #( t FROM w USING k = s-a )",
    "t = #( t FROM w USING k = k(2) )",
    "t = #( t FROM w USING k = k(k2) )",
    "t = #( t FROM w USING k = k(ks-l) )",
    "t = #( t FROM w USING k = k(lcl=>c) )",
    "t = #( t FROM w USING k = k(lsub=>c) )",
    "t = #( t FROM w USING k = k(lif=>ic) )",
    "t = #( t FROM w USING k = k(lcl=>lif~ic) )",
    "t = #( t FROM w USING k = k(oref->c) )",
    "t = #( t FROM w USING k = k(zvoid_class=>c) )",
    "t = #( t FROM w USING k = c4+k2(2) )",
    "t = #( t FROM w USING k = c4+k2(*) )",
    "t = #( t FROM w USING k = v )",
    "t = #( t FROM wv USING v = k )",
    "t = #( t FROM voidrows USING foo = k )",
  ]);
  invalid([
    ["t = #( t FROM w USING zz = k )", `component "zz" not found`],
    ["t = #( t FROM w USING k = zz )", `component "zz" not found`],
    ["t = #( t FROM w USING zz = zz )", `component "zz" not found`],
    ["t = #( t FROM w2 USING k = k zz = n )", `component "zz" not found`],
    ["t = #( t FROM w USING k = s-zz )", `component "s-zz" not found`],
    ["t = #( t FROM ws USING s-zz = k )", `component "s-zz" not found`],
    ["t = #( t FROM w USING k = n-a )", `component "n-a" not found`],
    ["t = #( t FROM w USING k-a = k )", `component "k-a" not found`],
    ["t = #( t FROM wint USING zz = n )", `component "zz" not found`],
    ["t = #( t FROM wint USING table_line-a = n )", `component "table_line-a" not found`],
    ["t = #( t FROM ws USING s = table_line-s )", `component "table_line-s" not found`],
    ["t = #( t FROM <sorted> USING k = k )", `component "k" not found`],
    ["t = #( t FROM w USING k = r->a )", `"r->a" is not a component`],
    ["t = #( t FROM w USING k = r->zz )", `"r->zz" is not a component`],
    ["t = #( t FROM ws USING s = r->* )", `"r->*" is not a component`],
    ["t = #( t FROM w USING k = tab[ 1 ]-a )", "is not a component"],
    ["t = #( t FROM ws USING s = tab[ 1 ] )", "is not a component"],
    ["t = #( t FROM ws USING s = tab[] )", `"tab[]" is not a component`],
    ["t = #( t FROM w USING k = k(len) )", `"len" is not a constant`],
    ["t = #( t FROM w USING k = c4+len )", `"len" is not a constant`],
    ["t = #( t FROM w USING k = c4+len(2) )", `"len" is not a constant`],
    ["t = #( t FROM w USING k = c4+len(len) )", `"len" is not a constant`],
    ["t = #( t FROM w USING k = k(sy-index) )", `"sy-index" is not a constant`],
    ["t = #( t FROM w USING k = k(st-n) )", `"st-n" is not a constant`],
    ["t = #( t FROM w USING k = k(space) )", `"space" is not a constant`],
    ["t = #( t FROM w USING k = k(lcl=>sv) )", `"lcl=>sv" is not a constant`],
    ["t = #( t FROM wstr USING str = str(len) )", `"len" is not a constant`],
    ["t = #( t FROM w USING k = n(2) )", "does not permit substrings"],
    ["t = #( t FROM w USING k = str(2) )", "of type string or xstring"],
    ["t = #( t FROM wstr USING str = str(2) )", "of type string or xstring"],
    ["t = #( t FROM wstr USING str = str(*) )", "of type string or xstring"],
    ["t = #( t FROM wstr USING str = str+0 )", "of type string or xstring"],
    ["t = #( t FROM wstr USING str = str+k2(2) )", "of type string or xstring"],
    ["t = #( t FROM wxs USING xs = xs(2) )", "of type string or xstring"],
  ]);
});
