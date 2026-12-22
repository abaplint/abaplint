import {expect} from "chai";
import {ExceptionCauseInlined} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {testRule, testRuleFix} from "./_utils";

function wrap(body: string): string {
  return `TRY.
    something( ).
  CATCH cx_root INTO DATA(lx_error).
${body}
ENDTRY.`;
}

const tests = [
  {abap: "WRITE 'hello'.", cnt: 0},
  {abap: "parser error", cnt: 0},

  // string template
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = |Failed: { lx_error->get_text( ) }|.`), cnt: 1, fix: true},
  // directly
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ).`), cnt: 1, fix: true},
  // concatenation, long text
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = \`Failed: \` && lx_error->get_longtext( ).`), cnt: 1, fix: true},
  // RAISE EXCEPTION NEW
  {abap: wrap(`RAISE EXCEPTION NEW cx_foo( text = |Failed: { lx_error->get_text( ) }| ).`), cnt: 1, fix: true},
  // single unnamed argument, nowhere to add previous
  {abap: wrap(`RAISE EXCEPTION NEW cx_foo( lx_error->get_text( ) ).`), cnt: 1, fix: false},
  // MESSAGE ... WITH
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo MESSAGE e001(zz) WITH lx_error->get_text( ).`), cnt: 1, fix: false},
  // THROW
  {abap: wrap(`DATA(lv_value) = COND string( WHEN 1 = 2 THEN \`a\`
  ELSE THROW cx_foo( text = lx_error->get_text( ) ) ).`), cnt: 1, fix: true},
  // CATCH INTO an existing variable
  {abap: `TRY.
    something( ).
  CATCH cx_root INTO lx_error.
    RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ).
ENDTRY.`, cnt: 1, fix: true},
  // a variable assigned from the caught exception
  {abap: wrap(`DATA(lx_cause) = lx_error.
RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_cause->get_text( ).`), cnt: 1, fix: true},
  // previous is something else
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ) previous = lx_error->previous.`), cnt: 1, fix: false},
  // nested in an inner TRY of the CATCH block
  {abap: wrap(`TRY.
    other( ).
  CATCH cx_bar.
    RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ).
ENDTRY.`), cnt: 1, fix: true},

  // previous passed
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ) previous = lx_error.`), cnt: 0},
  {abap: wrap(`RAISE EXCEPTION NEW cx_foo( text = lx_error->get_text( ) previous = lx_error ).`), cnt: 0},
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ) previous = CAST #( lx_error ).`), cnt: 0},
  {abap: wrap(`DATA(lx_cause) = lx_error.
RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ) previous = lx_cause.`), cnt: 0},
  // no text of the caught exception
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = \`Failed\`.`), cnt: 0},
  // text of another object
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = lo_other->get_text( ).`), cnt: 0},
  {abap: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->previous->get_text( ).`), cnt: 0},
  // the text is not an argument of a new exception
  {abap: wrap(`MESSAGE lx_error->get_text( ) TYPE 'E'.`), cnt: 0},
  {abap: wrap(`rv_text = lx_error->get_text( ).`), cnt: 0},
  {abap: wrap(`log( lx_error->get_text( ) ).`), cnt: 0},
  // an existing object
  {abap: wrap(`RAISE EXCEPTION lx_error.`), cnt: 0},
  // CATCH without INTO
  {abap: `TRY.
    something( ).
  CATCH cx_root.
    RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ).
ENDTRY.`, cnt: 0},
  // outside of the CATCH block
  {abap: `TRY.
    something( ).
  CATCH cx_root INTO DATA(lx_error).
    WRITE 'hello'.
ENDTRY.
RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_error->get_text( ).`, cnt: 0},
  // class in the error namespace which is not found
  {abap: wrap(`RAISE EXCEPTION TYPE zcx_unknown EXPORTING text = lx_error->get_text( ).`), cnt: 0},
  // local class without previous
  {abap: `CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING text TYPE string.
ENDCLASS.
CLASS lcx_error IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
` + wrap(`RAISE EXCEPTION TYPE lcx_error EXPORTING text = lx_error->get_text( ).`), cnt: 0},
  // local class with previous
  {abap: `CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING text TYPE string previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.
CLASS lcx_error IMPLEMENTATION.
  METHOD constructor.
    super->constructor( previous = previous ).
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
` + wrap(`RAISE EXCEPTION TYPE lcx_error EXPORTING text = lx_error->get_text( ).`), cnt: 1},
  // local class without own constructor, the void superclass is assumed to have previous
  {abap: `CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_error IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
` + wrap(`RAISE EXCEPTION TYPE lcx_error EXPORTING text = lx_error->get_text( ).`), cnt: 1},
];

testRule(tests, ExceptionCauseInlined);

const fixes = [
  {
    input: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = |Failed: { lx_error->get_text( ) }|.`),
    output: wrap(`RAISE EXCEPTION TYPE cx_foo EXPORTING text = |Failed: { lx_error->get_text( ) }| previous = lx_error.`),
  },
  {
    input: wrap(`RAISE EXCEPTION NEW cx_foo( text = lx_error->get_text( ) ).`),
    output: wrap(`RAISE EXCEPTION NEW cx_foo( text = lx_error->get_text( ) previous = lx_error ).`),
  },
  {
    input: wrap(`DATA(lx_cause) = lx_error.
RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_cause->get_text( ).`),
    output: wrap(`DATA(lx_cause) = lx_error.
RAISE EXCEPTION TYPE cx_foo EXPORTING text = lx_cause->get_text( ) previous = lx_error.`),
  },
];

testRuleFix(fixes, ExceptionCauseInlined);

describe("Rule: exception_cause_inlined, global classes", () => {
  async function run(constructor: string): Promise<number> {
    const clas = `CLASS zcx_error DEFINITION PUBLIC INHERITING FROM cx_static_check CREATE PUBLIC.
  PUBLIC SECTION.
    ${constructor}
ENDCLASS.
CLASS zcx_error IMPLEMENTATION.
ENDCLASS.`;
    const prog = wrap(`RAISE EXCEPTION TYPE zcx_error EXPORTING text = lx_error->get_text( ).`);
    const reg = new Registry()
      .addFile(new MemoryFile("zcx_error.clas.abap", clas))
      .addFile(new MemoryFile("zfoo.prog.abap", prog));
    await reg.parseAsync();
    return new ExceptionCauseInlined().initialize(reg).run(reg.getObject("PROG", "ZFOO")!).length;
  }

  it("constructor with previous", async () => {
    expect(await run("METHODS constructor IMPORTING text TYPE string OPTIONAL previous TYPE REF TO cx_root OPTIONAL.")).to.equal(1);
  });

  it("constructor without previous", async () => {
    expect(await run("METHODS constructor IMPORTING text TYPE string OPTIONAL.")).to.equal(0);
  });
});
