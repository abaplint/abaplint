import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {ChangingPassedTwice, ChangingPassedTwiceConf} from "../../src/rules";

const setup = `
TYPES: BEGIN OF ty_item,
         price TYPE p LENGTH 8 DECIMALS 2,
       END OF ty_item.
TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH EMPTY KEY.
TYPES: BEGIN OF ty_order,
         bonus TYPE i,
         count TYPE i,
         name  TYPE c LENGTH 10,
         items TYPE ty_items,
         self  TYPE REF TO data,
       END OF ty_order.
CLASS lcl_data DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA gs_static TYPE ty_order.
    DATA ms_order TYPE ty_order.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM lcl_data.
  PUBLIC SECTION.
    CONSTANTS gc_bonus TYPE i VALUE 2.
    CLASS-METHODS add IMPORTING iv TYPE i OPTIONAL iv2 TYPE i OPTIONAL CHANGING cs TYPE ty_order.
    CLASS-METHODS by_value IMPORTING VALUE(iv) TYPE i CHANGING cs TYPE ty_order.
    CLASS-METHODS changing_by_value IMPORTING iv TYPE i CHANGING VALUE(cs) TYPE ty_order.
    CLASS-METHODS item IMPORTING is TYPE ty_item CHANGING cs TYPE ty_order.
    CLASS-METHODS items IMPORTING it TYPE ty_items CHANGING cs TYPE ty_order.
    CLASS-METHODS order IMPORTING is TYPE ty_order CHANGING cs TYPE ty_order.
    CLASS-METHODS any IMPORTING ig TYPE any CHANGING cs TYPE ty_order.
    CLASS-METHODS to_any IMPORTING iv TYPE i CHANGING cg TYPE any.
    CLASS-METHODS text IMPORTING iv TYPE clike CHANGING cv TYPE clike.
    CLASS-METHODS number IMPORTING iv TYPE i CHANGING cv TYPE i.
    CLASS-METHODS output EXPORTING ev TYPE i CHANGING cs TYPE ty_order.
    CLASS-METHODS convert IMPORTING iv TYPE i EXPORTING ev TYPE i.
    CLASS-METHODS swap CHANGING ca TYPE i cb TYPE i.
    CLASS-METHODS row IMPORTING is TYPE ty_item CHANGING ct TYPE ty_items.
    CLASS-METHODS two_rows IMPORTING is TYPE ty_item CHANGING cs TYPE ty_item.
    CLASS-METHODS ref IMPORTING is TYPE ty_order CHANGING cr TYPE REF TO ty_order.
    CLASS-METHODS result IMPORTING iv TYPE i RETURNING VALUE(rv) TYPE i.
    METHODS run IMPORTING ir_order TYPE REF TO ty_order io_object TYPE REF TO lcl_data is_order TYPE ty_order.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD add.
  ENDMETHOD.
  METHOD by_value.
  ENDMETHOD.
  METHOD changing_by_value.
  ENDMETHOD.
  METHOD item.
  ENDMETHOD.
  METHOD items.
  ENDMETHOD.
  METHOD order.
  ENDMETHOD.
  METHOD any.
  ENDMETHOD.
  METHOD to_any.
  ENDMETHOD.
  METHOD text.
  ENDMETHOD.
  METHOD number.
  ENDMETHOD.
  METHOD output.
  ENDMETHOD.
  METHOD convert.
  ENDMETHOD.
  METHOD swap.
  ENDMETHOD.
  METHOD row.
  ENDMETHOD.
  METHOD two_rows.
  ENDMETHOD.
  METHOD ref.
  ENDMETHOD.
  METHOD result.
  ENDMETHOD.
  METHOD run.
    DATA order TYPE ty_order.
    DATA other TYPE ty_order.
    DATA item TYPE ty_item.
    DATA number TYPE i.
    DATA string TYPE string.
    DATA object TYPE REF TO lcl_data.
    DATA oref TYPE REF TO ty_order.
    DATA nref TYPE REF TO i.
    DATA void TYPE cl_unknown=>ty_unknown.
    FIELD-SYMBOLS <order> TYPE ty_order.
    FIELD-SYMBOLS <item> TYPE ty_item.
    FIELD-SYMBOLS <number> TYPE i.
    FIELD-SYMBOLS <string> TYPE string.
    FIELD-SYMBOLS <any> TYPE any.
    FIELD-SYMBOLS <void> TYPE cl_unknown=>ty_unknown.
`;

async function run(statement: string, reportPossible?: boolean): Promise<string[]> {
  const abap = setup + statement + "\n  ENDMETHOD.\nENDCLASS.";
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  const row = setup.split("\n").length;
  const rule = new ChangingPassedTwice();
  if (reportPossible !== undefined) {
    const conf = new ChangingPassedTwiceConf();
    conf.reportPossible = reportPossible;
    rule.setConfig(conf);
  }
  return rule.initialize(reg).run(reg.getFirstObject()!).map(i => {
    expect(i.getStart().getRow()).to.equal(row);
    return i.getMessage();
  });
}

const certain = (a: string, b: string, name = "cs") => `${a} overlaps ${b}, which is passed to CHANGING ${name} in the same call, pass a copy`;
const possible = (a: string, b: string, name = "cs") => certain(a, b, name).replace("overlaps", "can overlap");

const output = (message: string) => message.replace("pass a copy", "use another variable");

const tests: {call: string, expected: string[]}[] = [
  // the same variable
  {call: "add( EXPORTING iv = order-bonus CHANGING cs = order ).", expected: [certain("order-bonus", "order")]},
  {call: "CALL METHOD add EXPORTING iv = order-bonus CHANGING cs = order.", expected: [certain("order-bonus", "order")]},
  {call: "order( EXPORTING is = order CHANGING cs = order ).", expected: [certain("order", "order")]},
  {call: "order( EXPORTING is = order CHANGING cs = other ).", expected: []},
  {call: "add( EXPORTING iv = order-bonus iv2 = order-count CHANGING cs = order ).",
    expected: [certain("order-bonus", "order"), certain("order-count", "order")]},
  {call: "number( EXPORTING iv = order-bonus CHANGING cv = order-bonus ).", expected: [certain("order-bonus", "order-bonus", "cv")]},
  {call: "number( EXPORTING iv = order-bonus CHANGING cv = order-count ).", expected: []},
  {call: "items( EXPORTING it = order-items[] CHANGING cs = order ).", expected: [certain("order-items[]", "order")]},
  {call: "output( IMPORTING ev = order-bonus CHANGING cs = order ).", expected: [output(certain("order-bonus", "order"))]},
  {call: "swap( CHANGING ca = number cb = number ).", expected: [output(certain("number", "number", "ca"))]},
  {call: "swap( CHANGING ca = order-bonus cb = order-count ).", expected: []},
  // attributes
  {call: "add( EXPORTING iv = me->ms_order-bonus CHANGING cs = ms_order ).", expected: [certain("me->ms_order-bonus", "ms_order")]},
  {call: "add( EXPORTING iv = lcl_data=>gs_static-bonus CHANGING cs = gs_static ).",
    expected: [certain("lcl_data=>gs_static-bonus", "gs_static")]},
  {call: "add( EXPORTING iv = object->ms_order-bonus CHANGING cs = object->ms_order ).",
    expected: [certain("object->ms_order-bonus", "object->ms_order")]},
  {call: "add( EXPORTING iv = ms_order-bonus CHANGING cs = order ).", expected: []},
  // rows
  {call: "row( EXPORTING is = order-items[ 1 ] CHANGING ct = order-items ).",
    expected: [certain("order-items[ 1 ]", "order-items", "ct")]},
  {call: "two_rows( EXPORTING is = order-items[ 1 ] CHANGING cs = order-items[ 2 ] ).", expected: []},
  {call: "two_rows( EXPORTING is = order-items[ 1 ] CHANGING cs = order-items[ number ] ).",
    expected: [possible("order-items[ 1 ]", "order-items[ number ]")]},
  // substrings
  {call: "text( EXPORTING iv = order-name+0(2) CHANGING cv = order-name ).", expected: [certain("order-name+0(2)", "order-name", "cv")]},
  {call: "text( EXPORTING iv = order-name(2) CHANGING cv = order-name+2(2) ).", expected: []},
  {call: "text( EXPORTING iv = order-name(2) CHANGING cv = order-name+number(2) ).",
    expected: [possible("order-name(2)", "order-name+number(2)", "cv")]},
  {call: "text( EXPORTING iv = order-name+number(2) CHANGING cv = order-name ).",
    expected: [certain("order-name+number(2)", "order-name", "cv")]},
  {call: "text( EXPORTING iv = order-name+number(2) CHANGING cv = order-name+number(2) ).",
    expected: [certain("order-name+number(2)", "order-name+number(2)", "cv")]},
  // field symbols
  {call: "item( EXPORTING is = <item> CHANGING cs = order ).", expected: [possible("<item>", "order")]},
  {call: "item( EXPORTING is = item CHANGING cs = <order> ).", expected: [possible("item", "<order>")]},
  {call: "add( EXPORTING iv = <order>-bonus CHANGING cs = <order> ).", expected: [certain("<order>-bonus", "<order>")]},
  {call: "swap( CHANGING ca = <order>-bonus cb = <order>-count ).", expected: []},
  {call: "text( EXPORTING iv = <string> CHANGING cv = order-name ).", expected: []},
  {call: "any( EXPORTING ig = <string> CHANGING cs = order ).", expected: []},
  {call: "item( EXPORTING is = item CHANGING cs = order ).", expected: []},
  // data references
  {call: "add( EXPORTING iv = nref->* CHANGING cs = order ).", expected: [possible("nref->*", "order")]},
  {call: "add( EXPORTING iv = oref->bonus CHANGING cs = oref->* ).", expected: [certain("oref->bonus", "oref->*")]},
  {call: "add( EXPORTING iv = oref->bonus CHANGING cs = order ).", expected: [possible("oref->bonus", "order")]},
  {call: "number( EXPORTING iv = oref->bonus CHANGING cv = oref->count ).", expected: []},
  {call: "ref( EXPORTING is = oref->* CHANGING cr = oref ).", expected: []},
  // references that are read-only, the data they point to is not
  {call: "add( EXPORTING iv = ir_order->bonus CHANGING cs = ir_order->* ).", expected: [certain("ir_order->bonus", "ir_order->*")]},
  {call: "add( EXPORTING iv = ir_order->bonus CHANGING cs = order ).", expected: [possible("ir_order->bonus", "order")]},
  {call: "number( EXPORTING iv = ir_order->bonus CHANGING cv = ir_order->count ).", expected: []},
  {call: "add( EXPORTING iv = io_object->ms_order-bonus CHANGING cs = io_object->ms_order ).",
    expected: [certain("io_object->ms_order-bonus", "io_object->ms_order")]},
  {call: "FINAL(fref) = oref. add( EXPORTING iv = fref->bonus CHANGING cs = fref->* ).", expected: [certain("fref->bonus", "fref->*")]},
  {call: "FINAL(fobj) = object. add( EXPORTING iv = fobj->ms_order-bonus CHANGING cs = fobj->ms_order ).",
    expected: [certain("fobj->ms_order-bonus", "fobj->ms_order")]},
  {call: "add( EXPORTING iv = is_order-bonus CHANGING cs = order ).", expected: []},
  {call: "FINAL(fnumber) = order-bonus. add( EXPORTING iv = fnumber CHANGING cs = <order> ).", expected: []},
  // an importing parameter that is passed on, a documented limit
  {call: "add( EXPORTING iv = is_order-bonus CHANGING cs = <order> ).", expected: []},
  {call: "add( EXPORTING iv = is_order-bonus CHANGING cs = ms_order ).", expected: []},
  // two object references, a documented limit
  {call: "add( EXPORTING iv = object->ms_order-bonus CHANGING cs = io_object->ms_order ).", expected: []},
  {call: "add( EXPORTING iv = object->ms_order-bonus CHANGING cs = ms_order ).", expected: []},
  // no CHANGING, a documented limit
  {call: "convert( EXPORTING iv = number IMPORTING ev = number ).", expected: []},
  // generic types
  {call: "any( EXPORTING ig = <any> CHANGING cs = order ).", expected: [possible("<any>", "order")]},
  {call: "any( EXPORTING ig = string CHANGING cs = order ).", expected: []},
  {call: "to_any( EXPORTING iv = number CHANGING cg = <any> ).", expected: [possible("number", "<any>", "cg")]},
  {call: "to_any( EXPORTING iv = order-bonus CHANGING cg = order ).", expected: [certain("order-bonus", "order", "cg")]},
  // unknown types
  {call: "any( EXPORTING ig = <void> CHANGING cs = order ).", expected: []},
  {call: "to_any( EXPORTING iv = <number> CHANGING cg = void ).", expected: []},
  {call: "to_any( EXPORTING iv = void-field CHANGING cg = void ).", expected: [certain("void-field", "void", "cg")]},
  {call: "cl_unknown=>add( EXPORTING iv = order-bonus CHANGING cs = order ).", expected: []},
  // copies
  {call: "by_value( EXPORTING iv = order-bonus CHANGING cs = order ).", expected: []},
  {call: "changing_by_value( EXPORTING iv = order-bonus CHANGING cs = order ).", expected: []},
  {call: "add( EXPORTING iv = 2 CHANGING cs = <order> ).", expected: []},
  {call: "add( EXPORTING iv = gc_bonus CHANGING cs = <order> ).", expected: []},
  {call: "add( EXPORTING iv = sy-tabix CHANGING cs = <order> ).", expected: []},
  {call: "add( EXPORTING iv = order-bonus + 1 CHANGING cs = order ).", expected: []},
  {call: "add( EXPORTING iv = ( order-bonus ) CHANGING cs = order ).", expected: []},
  {call: "add( EXPORTING iv = CONV #( order-bonus ) CHANGING cs = order ).", expected: []},
  {call: "add( EXPORTING iv = result( order-bonus ) CHANGING cs = order ).", expected: []},
  {call: "add( CHANGING cs = order ).", expected: []},
];

describe("Rule: changing_passed_twice", () => {
  it("parser error", async () => {
    expect(await run("sdf lksjdf lkj sdf.")).to.deep.equal([]);
  });

  for (const test of tests) {
    it(test.call, async () => {
      expect(await run("    " + test.call, true)).to.deep.equal(test.expected);
      // by default, only what is certain
      const byDefault = test.expected.filter(m => !m.includes(" can overlap "));
      expect(await run("    " + test.call)).to.deep.equal(byDefault);
    });
  }

  it("certain and possible in the same call, by default only the certain one", async () => {
    const call = "    add( EXPORTING iv = order-bonus iv2 = nref->* CHANGING cs = order ).";
    expect(await run(call)).to.deep.equal([certain("order-bonus", "order")]);
    expect(await run(call, true)).to.deep.equal([certain("order-bonus", "order"), possible("nref->*", "order")]);
  });

  it("the test code has no syntax errors", async () => {
    const abap = setup + tests.map(t => "    " + t.call).join("\n") + "\n  ENDMETHOD.\nENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
    await reg.parseAsync();
    const issues = reg.findIssues().filter(i => i.getKey() === "check_syntax" || i.getKey() === "parser_error");
    expect(issues.map(i => i.getStart().getRow() + ": " + i.getMessage())).to.deep.equal([]);
  });
});
