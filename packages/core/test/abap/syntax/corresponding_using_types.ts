import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
CLASS lcl_a DEFINITION.
ENDCLASS.
CLASS lcl_a IMPLEMENTATION.
ENDCLASS.
CLASS lcl_b DEFINITION INHERITING FROM lcl_a.
ENDCLASS.
CLASS lcl_b IMPLEMENTATION.
ENDCLASS.
CONSTANTS gc TYPE i VALUE 1.
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
       END OF ty_s.
TYPES: BEGIN OF ty_names,
         x TYPE c LENGTH 1,
         y TYPE c LENGTH 1,
       END OF ty_names.
TYPES: BEGIN OF ty_longer,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 2,
       END OF ty_longer.
TYPES: BEGIN OF ty_nested,
         x TYPE ty_s,
       END OF ty_nested.
TYPES: BEGIN OF ty_nested2,
         x TYPE ty_nested,
       END OF ty_nested2.
TYPES BEGIN OF ty_include.
INCLUDE TYPE ty_s.
TYPES END OF ty_include.
TYPES BEGIN OF ty_group.
INCLUDE TYPE ty_s AS g.
TYPES END OF ty_group.
TYPES: BEGIN OF ty_nested_group,
         x TYPE ty_group,
       END OF ty_nested_group.
TYPES: BEGIN OF ty_flat3,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
         c TYPE c LENGTH 1,
       END OF ty_flat3.
TYPES BEGIN OF ty_group3.
INCLUDE TYPE ty_s AS g.
TYPES c TYPE c LENGTH 1.
TYPES END OF ty_group3.
TYPES: BEGIN OF ty_behind,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
         x TYPE ty_s,
       END OF ty_behind.
TYPES: BEGIN OF ty_unknown,
         a TYPE c LENGTH 1,
         b TYPE zvoid_type,
       END OF ty_unknown.
TYPES: BEGIN OF ty_row,
         c1     TYPE c LENGTH 1,
         c2     TYPE c LENGTH 2,
         c3     TYPE c LENGTH 3,
         c8     TYPE c LENGTH 8,
         i      TYPE i,
         i8     TYPE int8,
         str    TYPE string,
         xs     TYPE xstring,
         n2     TYPE n LENGTH 2,
         n4     TYPE n LENGTH 4,
         d      TYPE d,
         t      TYPE t,
         x2     TYPE x LENGTH 2,
         x4     TYPE x LENGTH 4,
         p      TYPE p LENGTH 5 DECIMALS 0,
         p2     TYPE p LENGTH 5 DECIMALS 2,
         f      TYPE f,
         df     TYPE decfloat34,
         s      TYPE ty_s,
         names  TYPE ty_names,
         longer TYPE ty_longer,
         nested TYPE ty_nested,
         nested2 TYPE ty_nested2,
         include TYPE ty_include,
         group TYPE ty_group,
         nested_group TYPE ty_nested_group,
         flat3  TYPE ty_flat3,
         group3 TYPE ty_group3,
         behind TYPE ty_behind,
         unknown TYPE ty_unknown,
         tab    TYPE ty_ints,
         ri     TYPE REF TO i,
         ri2    TYPE REF TO i,
         rc     TYPE REF TO ty_c2,
         rd     TYPE REF TO data,
         oa     TYPE REF TO lcl_a,
         oa2    TYPE REF TO lcl_a,
         ob     TYPE REF TO lcl_b,
         oo     TYPE REF TO object,
         void   TYPE zvoid_type,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA hd TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH HEADER LINE.
DATA tc TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
DATA ti TYPE ty_ints.
DATA voided TYPE STANDARD TABLE OF zvoid_type WITH EMPTY KEY.
DATA lvoided TYPE SORTED TABLE OF zvoid_type WITH UNIQUE KEY foo.
DATA lline TYPE SORTED TABLE OF ty_c2 WITH UNIQUE KEY table_line.
DATA lc2 TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY c2.
DATA li TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY i.
DATA lstr TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY str.
DATA ln2 TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY n2.
DATA lx2 TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY x2.
DATA ld TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY d.
DATA lp TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY p.
DATA lf TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY f.
DATA ls TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY s.
DATA lnested TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY nested.
DATA lgroup TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY group.
DATA lflat3 TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY flat3.
DATA lsa TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY s-a.
DATA lri TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY ri.
DATA lrd TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY rd.
DATA loa TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY oa.
DATA lob TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY ob.
DATA lvoid TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY void.
DATA lsec TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY
  WITH UNIQUE SORTED KEY sk COMPONENTS c2 i.
FIELD-SYMBOLS <t> LIKE t.

START-OF-SELECTION.
  `;

function run(abap: string): string[] {
  return runProgram(definitions + abap).map(i => i.getMessage());
}

describe("syntax, CORRESPONDING ... FROM lookup_tab USING, types of the components", () => {

  const fine = [
    "t = CORRESPONDING #( t FROM lc2 USING c2 = c2 ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = c3(2) ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = c3+1(2) ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = c3+gc ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = c2(*) ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = s(2) ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = s(*) ).",
    "t = CORRESPONDING #( t FROM ln2 USING n2 = n4(2) ).",
    "t = CORRESPONDING #( t FROM ln2 USING n2 = d(2) ).",
    "t = CORRESPONDING #( t FROM lx2 USING x2 = x4(2) ).",
    "t = CORRESPONDING #( t FROM lf USING f = f ).",
    "t = CORRESPONDING #( t FROM ls USING s = names ).",
    "t = CORRESPONDING #( t FROM ls USING s = nested-x ).",
    "t = CORRESPONDING #( t FROM ls USING s = include ).",
    "t = CORRESPONDING #( t FROM ls USING s = group ).",
    "t = CORRESPONDING #( t FROM ls USING s = group-g ).",
    "t = CORRESPONDING #( t FROM ls USING s = unknown ).",
    "t = CORRESPONDING #( t FROM lgroup USING group = s ).",
    "t = CORRESPONDING #( t FROM lgroup USING group = include ).",
    "t = CORRESPONDING #( t FROM lnested USING nested = nested_group ).",
    "t = CORRESPONDING #( t FROM lflat3 USING flat3 = group3 ).",
    "t = CORRESPONDING #( t FROM lsa USING s-a = c1 ).",
    "t = CORRESPONDING #( t FROM lsa USING s-a = c2(1) ).",
    "t = CORRESPONDING #( t FROM lsa USING s-a = nested-x-b ).",
    "t = CORRESPONDING #( t FROM lri USING ri = ri2 ).",
    "t = CORRESPONDING #( t FROM lrd USING rd = rd ).",
    "t = CORRESPONDING #( t FROM loa USING oa = oa2 ).",
    "t = CORRESPONDING #( t FROM lvoid USING void = i ).",
    "t = CORRESPONDING #( t FROM li USING i = void ).",
    "t = CORRESPONDING #( voided FROM li USING i = foo ).",
    "t = CORRESPONDING #( t FROM lvoided USING foo = i ).",
    "t = CORRESPONDING #( t FROM lsec USING KEY sk c2 = c2 i = i ).",
    "t = CORRESPONDING #( t FROM lline USING table_line = c2 ).",
    "t = CORRESPONDING #( t FROM lc2 USING c2 = c2 MAPPING i = f ).",
  ];
  for (const abap of fine) {
    it(abap + " is fine", () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const incompatible: [string, string, string][] = [
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = c3 ).", "c3", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = c2(1) ).", "c2(1)", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = c2+1 ).", "c2+1", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = c2+gc(1) ).", "c2+gc(1)", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = i ).", "i", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = str ).", "str", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = n2 ).", "n2", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = n4(2) ).", "n4(2)", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = d(2) ).", "d(2)", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = s ).", "s", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = s(1) ).", "s(1)", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = tab ).", "tab", "c2"],
    ["t = CORRESPONDING #( t FROM lc2 USING c2 = ri ).", "ri", "c2"],
    ["t = CORRESPONDING #( t FROM li USING i = i8 ).", "i8", "i"],
    ["t = CORRESPONDING #( t FROM li USING i = p ).", "p", "i"],
    ["t = CORRESPONDING #( t FROM lstr USING str = c2 ).", "c2", "str"],
    ["t = CORRESPONDING #( t FROM lstr USING str = xs ).", "xs", "str"],
    ["t = CORRESPONDING #( t FROM lx2 USING x2 = x4 ).", "x4", "x2"],
    ["t = CORRESPONDING #( t FROM ld USING d = c8 ).", "c8", "d"],
    ["t = CORRESPONDING #( t FROM ld USING d = t ).", "t", "d"],
    ["t = CORRESPONDING #( t FROM lp USING p = p2 ).", "p2", "p"],
    ["t = CORRESPONDING #( t FROM lf USING f = df ).", "df", "f"],
    ["t = CORRESPONDING #( t FROM ls USING s = c2 ).", "c2", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = s(2) ).", "s(2)", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = s(*) ).", "s(*)", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = longer ).", "longer", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = tab ).", "tab", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = nested ).", "nested", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = nested2 ).", "nested2", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = nested_group ).", "nested_group", "s"],
    ["t = CORRESPONDING #( t FROM ls USING s = group3 ).", "group3", "s"],
    ["t = CORRESPONDING #( t FROM lgroup USING group = nested ).", "nested", "group"],
    ["t = CORRESPONDING #( t FROM lgroup USING group = behind ).", "behind", "group"],
    ["t = CORRESPONDING #( t FROM lnested USING nested = s ).", "s", "nested"],
    ["t = CORRESPONDING #( t FROM lnested USING nested = nested2 ).", "nested2", "nested"],
    ["t = CORRESPONDING #( t FROM lflat3 USING flat3 = behind ).", "behind", "flat3"],
    ["t = CORRESPONDING #( t FROM lsa USING s-a = c2 ).", "c2", "s-a"],
    ["t = CORRESPONDING #( t FROM lri USING ri = rc ).", "rc", "ri"],
    ["t = CORRESPONDING #( t FROM lri USING ri = rd ).", "rd", "ri"],
    ["t = CORRESPONDING #( t FROM lri USING ri = oa ).", "oa", "ri"],
    ["t = CORRESPONDING #( t FROM lri USING ri = i ).", "i", "ri"],
    ["t = CORRESPONDING #( t FROM lrd USING rd = ri ).", "ri", "rd"],
    ["t = CORRESPONDING #( t FROM loa USING oa = ob ).", "ob", "oa"],
    ["t = CORRESPONDING #( t FROM loa USING oa = oo ).", "oo", "oa"],
    ["t = CORRESPONDING #( t FROM lob USING ob = oa ).", "oa", "ob"],
    ["t = CORRESPONDING #( t FROM lsec USING KEY sk c2 = c2 i = c2 ).", "c2", "i"],
    ["t = CORRESPONDING #( hd[] FROM lc2 USING c2 = i ).", "i", "c2"],
    ["t = CORRESPONDING #( <t> FROM lc2 USING c2 = i ).", "i", "c2"],
    ["t = CORRESPONDING #( t DISCARDING DUPLICATES FROM lc2 USING c2 = i ).", "i", "c2"],
    ["ti = CORRESPONDING #( ti FROM lline USING table_line = table_line ).", "table_line", "table_line"],
    ["t = CORRESPONDING #( t FROM lline USING table_line = i ).", "i", "table_line"],
  ];
  for (const [abap, component, keyComponent] of incompatible) {
    it(abap + " gives an error", () => {
      expect(run(abap)).to.deep.equal([`CORRESPONDING, the type of "${component
      }" is not compatible with the type of "${keyComponent}" of the lookup table`]);
    });
  }

  it("both pairs are checked, the first one is reported", () => {
    const messages = run("t = CORRESPONDING #( t FROM lsec USING KEY sk c2 = i i = c2 ).");
    expect(messages[0]).to.contain(`the type of "i" is not compatible with the type of "c2"`);
  });

  it("a length outside the component gives an error", () => {
    const messages = run("t = CORRESPONDING #( t FROM lc2 USING c2 = c2(5) ).");
    expect(messages[0]).to.contain("Length 5 exceeds");
  });

});
