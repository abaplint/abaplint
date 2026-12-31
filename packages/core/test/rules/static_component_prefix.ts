import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {StaticComponentPrefix, StaticComponentPrefixConf} from "../../src/rules";
import {testRule, testRuleFixAll} from "./_utils";

const source = (body: string, method = "run", definition = "") => `TYPES ty_program TYPE i.
INTERFACE lif.
  TYPES itype TYPE i.
  CONSTANTS iconst TYPE i VALUE 1.
  CLASS-DATA iattr TYPE i.
  CLASS-METHODS imeth.
ENDINTERFACE.
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    TYPES ty_inherited TYPE i.
    CONSTANTS inherited_const TYPE i VALUE 1.
    CLASS-DATA inherited TYPE i.
    CLASS-METHODS inherited_method.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD inherited_method.
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES aattr FOR lif~iattr.
    ALIASES aconst FOR lif~iconst.
    ALIASES ameth FOR lif~imeth.
    ALIASES atype FOR lif~itype.
    TYPES: BEGIN OF ty_row,
             a TYPE i,
             b TYPE i,
           END OF ty_row.
    TYPES: BEGIN OF ENUM ty_color,
             red,
             blue,
           END OF ENUM ty_color.
    TYPES: BEGIN OF ENUM ty_size STRUCTURE size,
             small,
             large,
           END OF ENUM ty_size STRUCTURE size.
    CONSTANTS const TYPE i VALUE 2.
    CONSTANTS: BEGIN OF group,
                 one TYPE i VALUE 1,
               END OF group.
    CLASS-DATA count TYPE i.
    CLASS-DATA text TYPE c LENGTH 20.
    CLASS-DATA row TYPE lcl=>ty_row.
    CLASS-DATA tab TYPE STANDARD TABLE OF lcl=>ty_row WITH DEFAULT KEY.
    CLASS-DATA ref TYPE REF TO lcl.
    CLASS-DATA color TYPE lcl=>ty_color.
    DATA inst TYPE i.
    CLASS-EVENTS changed EXPORTING VALUE(val) TYPE i.
    CLASS-METHODS smeth.
    CLASS-METHODS get IMPORTING val TYPE i DEFAULT const RETURNING VALUE(ret) TYPE i.
    CLASS-METHODS handle FOR EVENT changed OF lcl IMPORTING val.
    METHODS notify.
    METHODS hidden IMPORTING count TYPE i.
    METHODS run.
${definition}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~imeth.
  ENDMETHOD.
  METHOD smeth.
${method === "smeth" ? body : ""}
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
  METHOD handle.
  ENDMETHOD.
  METHOD notify.
  ENDMETHOD.
  METHOD hidden.
${method === "hidden" ? body : ""}
  ENDMETHOD.
  METHOD run.
${method === "run" ? body : ""}
  ENDMETHOD.
ENDCLASS.`;

const all: StaticComponentPrefixConf = {attributes: true, constants: true, methods: true, types: true};

// input and output are the body of a method
const fixes: {input: string, output: string, cnt: number, method?: string}[] = [
  // attributes
  {input: "count = 1.", output: "lcl=>count = 1.", cnt: 1},
  {input: "count = count + 1.", output: "lcl=>count = lcl=>count + 1.", cnt: 2},
  {input: "count = 1.", output: "lcl=>count = 1.", cnt: 1, method: "smeth"},
  {input: "COUNT = 1.", output: "lcl=>COUNT = 1.", cnt: 1},
  {input: "!count = 1.", output: "lcl=>count = 1.", cnt: 1},
  {input: "CLEAR: count, text.", output: "CLEAR: lcl=>count, lcl=>text.", cnt: 2},
  {input: "row-a = row-b.", output: "lcl=>row-a = lcl=>row-b.", cnt: 2},
  {input: "WRITE text+const(const).", output: "WRITE lcl=>text+lcl=>const(lcl=>const).", cnt: 3},
  {input: "WRITE |{ count }{ get( ) }|.", output: "WRITE |{ lcl=>count }{ lcl=>get( ) }|.", cnt: 2},
  {input: "ref->inst = 1.", output: "lcl=>ref->inst = 1.", cnt: 1},
  {input: "CREATE OBJECT ref.", output: "CREATE OBJECT lcl=>ref.", cnt: 1},
  {input: "DATA foo LIKE count.", output: "DATA foo LIKE lcl=>count.", cnt: 1},
  {input: "DATA foo LIKE LINE OF tab.", output: "DATA foo LIKE LINE OF lcl=>tab.", cnt: 1},
  // me->
  {input: "me->count = me->const.", output: "lcl=>count = lcl=>const.", cnt: 2},
  {input: "me->smeth( ).", output: "lcl=>smeth( ).", cnt: 1},
  {input: "ME->row-a = me->get( ).", output: "lcl=>row-a = lcl=>get( ).", cnt: 2},
  {input: "me->\n  count = 1.", output: "lcl=>count = 1.", cnt: 1},
  {input: "me->count = count.", output: "lcl=>count = count.", cnt: 1, method: "hidden"},
  // constants
  {input: "count = const.", output: "lcl=>count = lcl=>const.", cnt: 2},
  {input: "count = group-one.", output: "lcl=>count = lcl=>group-one.", cnt: 2},
  {input: "color = red.", output: "lcl=>color = lcl=>red.", cnt: 2},
  {input: "IF size-small = size-large.\nENDIF.", output: "IF lcl=>size-small = lcl=>size-large.\nENDIF.", cnt: 2},
  {input: "DATA foo TYPE i VALUE const.", output: "DATA foo TYPE i VALUE lcl=>const.", cnt: 1},
  {input: "DATA foo TYPE c LENGTH const.", output: "DATA foo TYPE c LENGTH lcl=>const.", cnt: 1},
  {input: "DATA foo(const) TYPE c.", output: "DATA foo(lcl=>const) TYPE c.", cnt: 1},
  {input: "DO const TIMES.\nENDDO.", output: "DO lcl=>const TIMES.\nENDDO.", cnt: 1},
  // methods
  {input: "smeth( ).", output: "lcl=>smeth( ).", cnt: 1},
  {input: "CALL METHOD smeth.", output: "CALL METHOD lcl=>smeth.", cnt: 1},
  {input: "count = get( get( count ) ).", output: "lcl=>count = lcl=>get( lcl=>get( lcl=>count ) ).", cnt: 4},
  {input: "SET HANDLER handle.", output: "SET HANDLER lcl=>handle.", cnt: 1},
  // types
  {input: "DATA foo TYPE ty_row.", output: "DATA foo TYPE lcl=>ty_row.", cnt: 1},
  {input: "DATA foo TYPE ty_row-a.", output: "DATA foo TYPE lcl=>ty_row-a.", cnt: 1},
  {input: "DATA foo TYPE REF TO ty_row.", output: "DATA foo TYPE REF TO lcl=>ty_row.", cnt: 1},
  {input: "DATA foo TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.", output: "DATA foo TYPE STANDARD TABLE OF lcl=>ty_row WITH DEFAULT KEY.", cnt: 1},
  {input: "FIELD-SYMBOLS <foo> TYPE ty_row.", output: "FIELD-SYMBOLS <foo> TYPE lcl=>ty_row.", cnt: 1},
  {input: "row = VALUE ty_row( a = const ).", output: "lcl=>row = VALUE lcl=>ty_row( a = lcl=>const ).", cnt: 3},
  {input: "DATA(foo) = NEW ty_row( a = 1 ).", output: "DATA(foo) = NEW lcl=>ty_row( a = 1 ).", cnt: 1},
  {input: "DATA foo TYPE REF TO data.\nCREATE DATA foo TYPE ty_row.", output: "DATA foo TYPE REF TO data.\nCREATE DATA foo TYPE lcl=>ty_row.", cnt: 1},
  {input: "DATA foo TYPE ty_color.", output: "DATA foo TYPE lcl=>ty_color.", cnt: 1},
  // inherited, interfaces and aliases
  {input: "inherited = inherited_const.", output: "lcl=>inherited = lcl=>inherited_const.", cnt: 2},
  {input: "inherited_method( ).", output: "lcl=>inherited_method( ).", cnt: 1},
  {input: "DATA foo TYPE ty_inherited.", output: "DATA foo TYPE lcl=>ty_inherited.", cnt: 1},
  {input: "lif~iattr = lif~iconst.", output: "lcl=>lif~iattr = lcl=>lif~iconst.", cnt: 2},
  {input: "lif~imeth( ).", output: "lcl=>lif~imeth( ).", cnt: 1},
  {input: "DATA foo TYPE lif~itype.", output: "DATA foo TYPE lcl=>lif~itype.", cnt: 1},
  {input: "aattr = aconst.", output: "lcl=>aattr = lcl=>aconst.", cnt: 2},
  {input: "ameth( ).", output: "lcl=>ameth( ).", cnt: 1},
  {input: "DATA foo TYPE atype.", output: "DATA foo TYPE lcl=>atype.", cnt: 1},
  // tables
  {input: "LOOP AT tab INTO row WHERE a = count.\nENDLOOP.", output: "LOOP AT lcl=>tab INTO lcl=>row WHERE a = lcl=>count.\nENDLOOP.", cnt: 3},
  {input: "READ TABLE tab INTO row INDEX const.", output: "READ TABLE lcl=>tab INTO lcl=>row INDEX lcl=>const.", cnt: 3},
  {input: "count = tab[ a = count ]-b.", output: "lcl=>count = lcl=>tab[ a = lcl=>count ]-b.", cnt: 3},
  // SQL
  {input: "SELECT COUNT(*) FROM t000 INTO @count.", output: "SELECT COUNT(*) FROM t000 INTO @lcl=>count.", cnt: 1},
  // only the parameter of the event
  {input: "RAISE EVENT changed EXPORTING val = count.", output: "RAISE EVENT changed EXPORTING val = lcl=>count.", cnt: 1},
];

// statements in the definition of the class, only the types are reported
const definitions: {input: string, output: string, cnt: number}[] = [
  {input: "TYPES foo TYPE ty_row.", output: "TYPES foo TYPE lcl=>ty_row.", cnt: 1},
  {input: "TYPES foo TYPE ty_row-a.", output: "TYPES foo TYPE lcl=>ty_row-a.", cnt: 1},
  {input: "TYPES foo TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.", output: "TYPES foo TYPE STANDARD TABLE OF lcl=>ty_row WITH DEFAULT KEY.", cnt: 1},
  {input: "TYPES foo TYPE ty_inherited.", output: "TYPES foo TYPE lcl=>ty_inherited.", cnt: 1},
  {input: "TYPES BEGIN OF foo.\nINCLUDE TYPE ty_row.\nTYPES END OF foo.", output: "TYPES BEGIN OF foo.\nINCLUDE TYPE lcl=>ty_row.\nTYPES END OF foo.", cnt: 1},
  {input: "TYPES: BEGIN OF foo,\n bar TYPE ty_row,\n END OF foo.", output: "TYPES: BEGIN OF foo,\n bar TYPE lcl=>ty_row,\n END OF foo.", cnt: 1},
  {input: "DATA foo TYPE ty_row.", output: "DATA foo TYPE lcl=>ty_row.", cnt: 1},
  {input: "CLASS-METHODS foo IMPORTING bar TYPE ty_row RETURNING VALUE(ret) TYPE ty_color.", output: "CLASS-METHODS foo IMPORTING bar TYPE lcl=>ty_row RETURNING VALUE(ret) TYPE lcl=>ty_color.", cnt: 2},
  {input: "CLASS-EVENTS foo EXPORTING VALUE(bar) TYPE ty_row.", output: "CLASS-EVENTS foo EXPORTING VALUE(bar) TYPE lcl=>ty_row.", cnt: 1},
];

const none: {abap: string, method?: string}[] = [
  {abap: "lcl=>count = lcl=>const."},
  {abap: "lcl=>smeth( )."},
  {abap: "CALL METHOD lcl=>smeth."},
  {abap: "DATA foo TYPE lcl=>ty_row."},
  // the class or interface that declares the component
  {abap: "lcl_super=>inherited = lcl_super=>inherited_const."},
  {abap: "lcl_super=>inherited_method( )."},
  {abap: "DATA foo TYPE lcl_super=>ty_inherited."},
  {abap: "lif=>iattr = lif=>iconst."},
  // instance components
  {abap: "inst = me->inst."},
  {abap: "notify( )."},
  {abap: "me->notify( )."},
  {abap: "DATA foo LIKE inst."},
  // another object
  {abap: "DATA lo TYPE REF TO lcl.\nlo->count = lo->get( )."},
  // hidden by a local declaration or parameter
  {abap: "DATA count TYPE i.\ncount = 1."},
  {abap: "WRITE count.", method: "hidden"},
  {abap: "TYPES ty_row TYPE i.\nDATA foo TYPE ty_row."},
  // the names of components and parameters
  {abap: "DATA: BEGIN OF ls,\n count TYPE i,\n END OF ls.\nls-count = 1."},
  {abap: "me->hidden( count = 1 )."},
  // not a type of the class
  {abap: "DATA foo TYPE i.\nDATA bar TYPE ty_program."},
  {abap: "TYPES ty_local TYPE i.\nDATA foo TYPE ty_local."},
  {abap: "DATA foo TYPE REF TO lcl."},
  {abap: "RAISE EVENT changed."},
  {abap: "WRITE strlen( 'a' )."},
];

testRule([
  {abap: "parser error.", cnt: 0},
  {abap: "TYPES ty TYPE i.\nDATA count TYPE ty.\ncount = 1.", cnt: 0},
  ...fixes.map(f => ({abap: source(f.input, f.method), cnt: f.cnt, fix: true})),
  ...definitions.map(d => ({abap: source("", "run", d.input), cnt: d.cnt, fix: true})),
  ...none.map(n => ({abap: source(n.abap, n.method), cnt: 0})),
  {abap: source("", "run", "CONSTANTS foo TYPE i VALUE const."), cnt: 0},
  // code in macros
  {abap: "DEFINE _inc.\n  count = count + 1.\nEND-OF-DEFINITION.\n" + source("_inc."), cnt: 0},
], StaticComponentPrefix, all);

const mixed = source("DATA foo TYPE ty_row.\ncount = get( const ).");
testRule([{abap: mixed, cnt: 0}], StaticComponentPrefix, undefined, "static_component_prefix, off by default");
testRule([{abap: mixed, cnt: 1}], StaticComponentPrefix, {attributes: true}, "static_component_prefix, attributes only");
testRule([{abap: mixed, cnt: 1}], StaticComponentPrefix, {constants: true}, "static_component_prefix, constants only");
testRule([{abap: mixed, cnt: 1}], StaticComponentPrefix, {methods: true}, "static_component_prefix, methods only");
testRule([{abap: mixed, cnt: 1}], StaticComponentPrefix, {types: true}, "static_component_prefix, types only");

function buildRule(): StaticComponentPrefix {
  const rule = new StaticComponentPrefix();
  rule.setConfig(all);
  return rule;
}

describe("static_component_prefix, fixes", () => {
  for (const f of fixes) {
    it(f.input, () => {
      testRuleFixAll(source(f.input, f.method), source(f.output, f.method), buildRule());
    });
  }
  for (const d of definitions) {
    it("definition, " + d.input, () => {
      testRuleFixAll(source("", "run", d.input), source("", "run", d.output), buildRule());
    });
  }
});

describe("static_component_prefix, global class", () => {
  it("messages and positions", () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES ty_count TYPE i.
    CONSTANTS max TYPE ty_count VALUE 2.
    CLASS-DATA count TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD run.
    count = 1.
    WRITE max.
    run( ).
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_foo.clas.abap", abap)).parse();
    const issues = buildRule().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.map(i => i.getStart().getRow() + ": " + i.getMessage())).to.deep.equal([
      `4: Use "zcl_foo=>" for the type "ty_count"`,
      `10: Use "zcl_foo=>" for the static attribute "count"`,
      `11: Use "zcl_foo=>" for the constant "max"`,
      `12: Use "zcl_foo=>" for the static method "run"`,
    ]);
  });
});
