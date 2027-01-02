import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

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

describe("syntax, CORRESPONDING ... FROM lookup_tab USING, additions", () => {
  valid([
    "t = #( EXACT t FROM w USING k = k )",
    "t = #( t FROM w USING k = k MAPPING n = n s = x )",
    "t = #( t FROM w USING k = k MAPPING ( s = s MAPPING a = b ) )",
    "t = #( t FROM w USING k = k MAPPING ( tab = tab MAPPING a = b ) )",
    "t = #( t FROM w USING k = k MAPPING n = n EXCEPT k )",
    "t = #( t FROM w USING k = k EXCEPT * )",
    // without a lookup table
    "t = #( BASE ( t ) t )",
    "t = #( DEEP t )",
    "t = #( t MAPPING n = DEFAULT 2 )",
    "t = #( t MAPPING h = h DISCARDING DUPLICATES )",
  ]);
  invalid([
    ["t = #( BASE ( t ) t FROM w USING k = k )", "BASE is not possible"],
    ["t = #( APPENDING ( t ) t FROM w USING k = k )", "APPENDING is not possible"],
    ["t = #( APPENDING BASE ( t ) t FROM w USING k = k )", "APPENDING is not possible"],
    ["t = #( DEEP t FROM w USING k = k )", "DEEP is not possible"],
    ["t = #( EXACT DEEP t FROM w USING k = k )", "DEEP is not possible"],
    ["t = #( DEEP EXACT t FROM w USING k = k )", "DEEP is not possible"],
    ["t = #( t FROM w USING k = k MAPPING n = DEFAULT 2 )", "DEFAULT is not possible"],
    ["t = #( t FROM w USING k = k MAPPING n = n DEFAULT 2 )", "DEFAULT is not possible"],
    ["t = #( t FROM w USING k = k MAPPING ( s = s MAPPING a = DEFAULT 'AB' ) )", "DEFAULT is not possible"],
    ["t = #( t FROM w USING k = k MAPPING h = h DISCARDING DUPLICATES )", "DISCARDING DUPLICATES is not possible"],
    ["t = #( t FROM w USING k = k MAPPING ( tab = tab DISCARDING DUPLICATES MAPPING a = b ) )", "DISCARDING DUPLICATES is not possible"],
  ]);
});

describe("syntax, CORRESPONDING ... FROM lookup_tab USING, operands", () => {
  valid([
    "t = #( hd[] FROM w USING k = k )",
    "t = #( t FROM whead[] USING k = k )",
    "t = #( t FROM wbody USING k = k )",
    "t = #( t FROM wr->* USING k = k )",
    "t = #( t FROM VALUE ty_w( ) USING k = k )",
    "t = #( t FROM voidtab USING k = k )",
    "t = #( voidtab FROM w USING k = k )",
    "hd[] = #( t FROM w USING k = k )",
    "voidtab = #( t FROM w USING k = k )",
    "<st> = #( t FROM w USING k = k )",
    "<any> = #( t FROM w USING k = k )",
    "DATA(x) = CORRESPONDING ty_t( t FROM w USING k = k )",
    "DATA(x) = lines( CORRESPONDING ty_t( t FROM w USING k = k ) )",
  ]);
  invalid([
    ["t = #( st FROM w USING k = k )", `"st" is not an internal table`],
    ["t = #( c2 FROM w USING k = k )", `"c2" is not an internal table`],
    ["t = #( hd FROM w USING k = k )", `"hd" is not an internal table`],
    ["t = #( oref FROM w USING k = k )", `"oref" is not an internal table`],
    ["t = #( <a> FROM w USING k = k )", `"<a>" is not an internal table`],
    ["t = #( dr->* FROM w USING k = k )", `"dr->*" is not an internal table`],
    ["t = #( t FROM st USING k = k )", `"st" is not an internal table`],
    ["t = #( t FROM whead USING k = k )", `"whead" is not an internal table`],
    ["t = #( t FROM <a> USING k = k )", `"<a>" is not an internal table`],
    ["st = #( t FROM w USING k = k )", "the target must be an internal table"],
    ["c2 = #( t FROM w USING k = k )", "the target must be an internal table"],
    ["DATA(x) = CORRESPONDING ty_row( t FROM w USING k = k )", "the target must be an internal table"],
    // the components of generic rows are not known
    ["t = #( <any> FROM w USING k = k )", "is generic"],
    ["t = #( <st> FROM w USING k = k )", "is generic"],
    ["t = #( <st> FROM wline USING table_line = table_line )", `component "table_line" not found`],
  ]);
});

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

describe("syntax, CORRESPONDING ... FROM lookup_tab USING, key", () => {
  valid([
    "t = #( t FROM w USING k = k )",
    "t = #( t FROM w USING KEY primary_key k = k )",
    "t = #( t FROM wa USING KEY pa k = k )",
    "t = #( t FROM w2 USING n = n k = k )",
    "t = #( t FROM h2 USING n = n k = k )",
    "t = #( t FROM wsec USING KEY sk n = n k = k )",
    "t = #( t FROM wsec USING KEY hk k = k )",
    "t = #( t FROM wsec USING KEY ha k = k )",
    "t = #( t FROM ws USING s = x )",
    "t = #( t FROM ws USING s-b = k s-a = k )",
    "t = #( t FROM wsa USING s = s )",
    "t = #( t FROM wsa USING s-a = k s-b = k )",
    "t = #( t FROM wline USING table_line = s )",
    "t = #( t FROM wline USING a = k b = k )",
    "t = #( t FROM wint USING table_line = n )",
    "t = #( t FROM wg USING g = s )",
    "t = #( t FROM wg USING a = k b = k )",
    "t = #( t FROM wg USING g-a = k g-b = k )",
    "t = #( t FROM wgab USING g = s )",
    "t = #( t FROM wgab USING a = k g-b = k )",
    // the key is generic
    "t = #( t FROM <generic> USING k = k )",
    "t = #( t FROM <generic> USING KEY primary_key n = n )",
  ]);
  invalid([
    ["t = #( t FROM std USING k = k )", `a sorted or hashed key of "std" is needed`],
    ["t = #( t FROM std USING KEY primary_key k = k )", `a sorted or hashed key of "std" is needed`],
    ["t = #( t FROM wsec USING k = k )", `a sorted or hashed key of "wsec" is needed`],
    ["t = #( t FROM hd[] USING k = k )", `a sorted or hashed key of "hd[]" is needed`],
    ["t = #( t FROM w USING KEY nope k = k )", `"w" has no key "nope"`],
    ["t = #( t FROM w USING KEY loop_key k = k )", `"w" has no key "loop_key"`],
    ["t = #( t FROM <generic> USING KEY sk k = k )", `"<generic>" has no key "sk"`],
    ["t = #( t FROM w USING k = k n = n )", `"n" is not a component of the key`],
    ["t = #( t FROM wsec USING KEY hk k = k n = n )", `"n" is not a component of the key`],
    ["t = #( t FROM w USING k = k k = k )", `"k" is specified twice`],
    ["t = #( t FROM ws USING s = s s = x )", `"s" is specified twice`],
    ["t = #( t FROM ws USING s = s s-a = k )", `"s-a" is specified twice`],
    ["t = #( t FROM wgab USING a = k g-a = k b = k )", `"g-a" is specified twice`],
    ["t = #( t FROM w2 USING k = k )", `"n" of the key "primary_key" is missing`],
    ["t = #( t FROM h2 USING k = k )", `"n" of the key "primary_key" is missing`],
    ["t = #( t FROM w2 USING n = n )", `"k" of the key "primary_key" is missing`],
    ["t = #( t FROM wsec USING KEY sk k = k )", `"n" of the key "sk" is missing`],
    ["t = #( t FROM ws USING s-a = k )", `"s-b" of the key "primary_key" is missing`],
    ["t = #( t FROM wsa USING s-a = k )", `"s-b" of the key "primary_key" is missing`],
    ["t = #( t FROM wline USING a = k )", `"b" of the key "primary_key" is missing`],
    ["t = #( t FROM wg USING a = k )", `"b" of the key "primary_key" is missing`],
  ]);
});
