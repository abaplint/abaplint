import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {SelfReference, SelfReferenceConf} from "../../src/rules";
import {testRule, testRuleFixAll} from "./_utils";

const source = (body: string, method = "run") => `INTERFACE lif.
  DATA iattr TYPE i.
  METHODS imeth.
ENDINTERFACE.
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    DATA inherited TYPE i.
    METHODS inherited_method.
    METHODS redefined.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD inherited_method.
  ENDMETHOD.
  METHOD redefined.
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES al FOR lif~iattr.
    ALIASES am FOR lif~imeth.
    TYPES: BEGIN OF ty_row,
             a TYPE i,
             b TYPE i,
           END OF ty_row.
    CONSTANTS const TYPE i VALUE 2.
    CLASS-DATA stat TYPE i.
    DATA count TYPE i.
    DATA text TYPE string.
    DATA row TYPE ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA ref TYPE REF TO lcl.
    EVENTS changed EXPORTING VALUE(val) TYPE i.
    CLASS-METHODS smeth.
    METHODS notify.
    METHODS get IMPORTING val TYPE i DEFAULT 1 RETURNING VALUE(ret) TYPE i.
    METHODS handle FOR EVENT changed OF lcl IMPORTING val.
    METHODS like_attribute IMPORTING val LIKE count.
    METHODS hidden IMPORTING count TYPE i.
    METHODS redefined REDEFINITION.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~imeth.
  ENDMETHOD.
  METHOD smeth.
${method === "smeth" ? body : ""}
  ENDMETHOD.
  METHOD notify.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
  METHOD handle.
  ENDMETHOD.
  METHOD like_attribute.
  ENDMETHOD.
  METHOD hidden.
${method === "hidden" ? body : ""}
  ENDMETHOD.
  METHOD redefined.
${method === "redefined" ? body : ""}
  ENDMETHOD.
  METHOD run.
${method === "run" ? body : ""}
  ENDMETHOD.
ENDCLASS.`;

const both: SelfReferenceConf = {attributes: true, methods: true};

// in, out, both are the body of a method
const fixes: {input: string, output: string, cnt: number}[] = [
  {input: "count = 1.", output: "me->count = 1.", cnt: 1},
  {input: "count = count + 1.", output: "me->count = me->count + 1.", cnt: 2},
  {input: "COUNT = 1.", output: "me->COUNT = 1.", cnt: 1},
  {input: "!count = 1.", output: "me->count = 1.", cnt: 1},
  {input: "CLEAR: count, text.", output: "CLEAR: me->count, me->text.", cnt: 2},
  {input: "ADD 1 TO count.", output: "ADD 1 TO me->count.", cnt: 1},
  {input: "row-a = row-b.", output: "me->row-a = me->row-b.", cnt: 2},
  {input: "WRITE text+count(count).", output: "WRITE me->text+me->count(me->count).", cnt: 3},
  {input: "WRITE |a{ count }b{ get( ) }|.", output: "WRITE |a{ me->count }b{ me->get( ) }|.", cnt: 2},
  // inherited, interfaces and aliases
  {input: "inherited = 1.", output: "me->inherited = 1.", cnt: 1},
  {input: "lif~iattr = al.", output: "me->lif~iattr = me->al.", cnt: 2},
  {input: "inherited_method( ).", output: "me->inherited_method( ).", cnt: 1},
  {input: "lif~imeth( ).", output: "me->lif~imeth( ).", cnt: 1},
  {input: "am( ).", output: "me->am( ).", cnt: 1},
  // methods
  {input: "notify( ).", output: "me->notify( ).", cnt: 1},
  {input: "CALL METHOD notify.", output: "CALL METHOD me->notify.", cnt: 1},
  {input: "count = get( get( count ) ).", output: "me->count = me->get( me->get( me->count ) ).", cnt: 4},
  {input: "SET HANDLER handle FOR ref.", output: "SET HANDLER me->handle FOR me->ref.", cnt: 2},
  {input: "ref->notify( ).", output: "me->ref->notify( ).", cnt: 1},
  {input: "ref->count = 1.", output: "me->ref->count = 1.", cnt: 1},
  {input: "CREATE OBJECT ref.", output: "CREATE OBJECT me->ref.", cnt: 1},
  // tables
  {input: "LOOP AT tab INTO row WHERE a = count.\nENDLOOP.", output: "LOOP AT me->tab INTO me->row WHERE a = me->count.\nENDLOOP.", cnt: 3},
  {input: "READ TABLE tab INTO row INDEX count.", output: "READ TABLE me->tab INTO me->row INDEX me->count.", cnt: 3},
  {input: "APPEND row TO tab.", output: "APPEND me->row TO me->tab.", cnt: 2},
  {input: "SORT tab BY a.", output: "SORT me->tab BY a.", cnt: 1},
  {input: "count = tab[ a = count ]-b.", output: "me->count = me->tab[ a = me->count ]-b.", cnt: 3},
  {input: "count = lines( tab ).", output: "me->count = lines( me->tab ).", cnt: 2},
  // SQL
  {input: "SELECT COUNT(*) FROM t000 INTO @count.", output: "SELECT COUNT(*) FROM t000 INTO @me->count.", cnt: 1},
  // only the parameter of the event
  {input: "RAISE EVENT changed EXPORTING val = count.", output: "RAISE EVENT changed EXPORTING val = me->count.", cnt: 1},
];

const none: {abap: string, method?: string}[] = [
  {abap: "me->count = me->count + 1."},
  {abap: "me->notify( )."},
  {abap: "CALL METHOD me->notify."},
  {abap: "me->lif~iattr = me->al."},
  {abap: "RAISE EVENT changed."},
  // static components
  {abap: "stat = const."},
  {abap: "smeth( )."},
  {abap: "lcl=>stat = lcl=>const."},
  {abap: "lcl=>smeth( )."},
  {abap: "stat = 1.\nsmeth( ).", method: "smeth"},
  // another object
  {abap: "DATA lo TYPE REF TO lcl.\nlo->count = lo->get( )."},
  {abap: "DATA lo TYPE REF TO lcl.\nlo->\ncount = 1."},
  {abap: "NEW lcl( )->notify( )."},
  {abap: "super->redefined( ).", method: "redefined"},
  // hidden by a local variable or parameter
  {abap: "DATA count TYPE i.\ncount = 1."},
  {abap: "WRITE count.", method: "hidden"},
  // the names of components and parameters
  {abap: "DATA: BEGIN OF ls,\n count TYPE i,\n END OF ls.\nls-count = 1."},
  {abap: "me->hidden( count = 1 )."},
  // LIKE in declarations
  {abap: "DATA foo LIKE count."},
  {abap: "DATA foo LIKE LINE OF tab."},
  // built-in functions
  {abap: "WRITE strlen( 'a' )."},
];

testRule([
  {abap: "parser error.", cnt: 0},
  {abap: "DATA count TYPE i.\ncount = 1.", cnt: 0},
  ...fixes.map(f => ({abap: source(f.input), cnt: f.cnt, fix: true})),
  ...none.map(n => ({abap: source(n.abap, n.method), cnt: 0})),
  // code in macros
  {abap: "DEFINE _inc.\n  count = count + 1.\nEND-OF-DEFINITION.\n" + source("_inc."), cnt: 0},
], SelfReference, both);

const mixed = source("count = get( ).");
testRule([{abap: mixed, cnt: 0}], SelfReference, undefined, "self_reference, off by default");
testRule([{abap: mixed, cnt: 1}], SelfReference, {attributes: true}, "self_reference, attributes only");
testRule([{abap: mixed, cnt: 1}], SelfReference, {methods: true}, "self_reference, methods only");

describe("self_reference, fixes", () => {
  for (const f of fixes) {
    it(f.input, () => {
      const rule = new SelfReference();
      rule.setConfig(both);
      testRuleFixAll(source(f.input), source(f.output), rule);
    });
  }
});

describe("self_reference, global class", () => {
  it("messages and positions", () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA count TYPE i.
    METHODS run.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD run.
    count = 1.
    run( ).
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_foo.clas.abap", abap)).parse();
    const rule = new SelfReference();
    rule.setConfig(both);
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues.map(i => i.getStart().getRow() + ": " + i.getMessage())).to.deep.equal([
      `8: Use "me->" for the instance attribute "count"`,
      `9: Use "me->" for the instance method "run"`,
    ]);
  });
});
