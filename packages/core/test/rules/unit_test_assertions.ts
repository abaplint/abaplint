import {expect} from "chai";
import {UnitTestAssertions, UnitTestAssertionsConf} from "../../src/rules/unit_test_assertions";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {testRule} from "./_utils";

function testClass(body: string, definition = "FOR TESTING DURATION SHORT RISK LEVEL HARMLESS"): string {
  return `CLASS ltcl_test DEFINITION FINAL ${definition}.
  PRIVATE SECTION.
    DATA mv_value TYPE i.
    DATA mo_ref TYPE REF TO ltcl_test.
    METHODS test FOR TESTING.
    METHODS get RETURNING VALUE(rv_value) TYPE i.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA lv_count TYPE i.
    DATA lv_flag TYPE abap_bool.
    DATA lt_rows TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
${body}
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
ENDCLASS.`;
}

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "WRITE hello.", cnt: 0},

  // cannotFail, reported
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = lv_count exp = lv_count ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( exp = lv_count act = lv_count msg = 'count' ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = 1 exp = 1 ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = 'abc' exp = 'abc' ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = mo_ref->mv_value exp = MO_REF->MV_VALUE ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = abap_true exp = abap_true ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals_float( act = lv_count exp = lv_count ).`), cnt: 1},
  {abap: testClass(`cl_aunit_assert=>assert_equals( act = lv_count exp = lv_count ).`), cnt: 1},
  {abap: testClass(`CALL METHOD cl_abap_unit_assert=>assert_equals
      EXPORTING
        act = lv_count
        exp = lv_count.`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_true( abap_true ).`), cnt: 1},
  {abap: testClass(`CALL METHOD cl_abap_unit_assert=>assert_true( abap_true ).`), cnt: 1},
  {abap: testClass(`CALL METHOD cl_abap_unit_assert=>assert_true EXPORTING act = abap_true.`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_true( act = abap_true ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_true( 'X' ).`), cnt: 1},
  {abap: testClass(`IF lv_count = 2.
      cl_abap_unit_assert=>assert_true( abap_true ).
    ENDIF.`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_false( abap_false ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_false( space ).`), cnt: 1},
  {abap: testClass(`cl_abap_unit_assert=>assert_false( act = ' ' msg = 'never' ).`), cnt: 1},

  // cannotFail, not reported
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = lv_count exp = 2 ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = 'abc' exp = 'ABC' ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = 1 exp = 2 ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = abap_true exp = 'X' ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = get( ) exp = get( ) ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = lines( lt_rows ) exp = lines( lt_rows ) ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = NEW ltcl_test( ) exp = NEW ltcl_test( ) ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_differs( act = lv_count exp = lv_count ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_true( lv_flag ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_true( act = lv_flag msg = 'X' ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_true( abap_false ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_false( abap_true ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_bound( mo_ref ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_initial( lv_count ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>fail( ).`), cnt: 0},
  {abap: testClass(`cl_other_assert=>assert_equals( act = lv_count exp = lv_count ).`), cnt: 0},
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = lv_count exp = lv_count ).`, "FINAL"), cnt: 0},

  // assertStatement
  {abap: testClass(`ASSERT lv_count = 2.`), cnt: 1},
  {abap: testClass(`ASSERT lv_flag = abap_true.
    ASSERT lt_rows IS INITIAL.`), cnt: 2},
  {abap: testClass(`ASSERT lv_count = 2.`, "FINAL"), cnt: 0},
  {abap: `ASSERT 1 = 2.`, cnt: 0},
];

testRule(tests, UnitTestAssertions);

const cannotFailOff = new UnitTestAssertionsConf();
cannotFailOff.cannotFail = false;
testRule([
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = lv_count exp = lv_count ).`), cnt: 0},
  {abap: testClass(`ASSERT lv_count = 2.`), cnt: 1},
], UnitTestAssertions, cannotFailOff, "unit_test_assertions, cannotFail off");

const assertStatementOff = new UnitTestAssertionsConf();
assertStatementOff.assertStatement = false;
testRule([
  {abap: testClass(`cl_abap_unit_assert=>assert_equals( act = lv_count exp = lv_count ).`), cnt: 1},
  {abap: testClass(`ASSERT lv_count = 2.`), cnt: 0},
], UnitTestAssertions, assertStatementOff, "unit_test_assertions, assertStatement off");

function missing(body: string, helpers = "", inheriting = "", before = ""): string {
  return `${before}
CLASS ltcl_test DEFINITION ${inheriting} FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    DATA mo_foo TYPE REF TO zcl_foo.
    METHODS setup.
    METHODS test FOR TESTING RAISING cx_static_check.
    METHODS helper RETURNING VALUE(rv_value) TYPE i.
    METHODS nested.
    CLASS-METHODS static_helper.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD setup.
    mo_foo = NEW #( ).
  ENDMETHOD.
  METHOD test.
    ${body}
  ENDMETHOD.
  ${helpers}
ENDCLASS.`;
}

const ASSERTING_HELPER = `METHOD helper.
    cl_abap_unit_assert=>assert_bound( mo_foo ).
  ENDMETHOD.`;
const SILENT_HELPER = `METHOD helper.
    rv_value = mo_foo->run( ).
  ENDMETHOD.`;

function localClass(name: string, definition: string, body: string): string {
  return `CLASS ${name} DEFINITION ${definition}.
  PUBLIC SECTION.
    CLASS-METHODS check.
    METHODS base_helper.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
  METHOD check.
    ${body}
  ENDMETHOD.
  METHOD base_helper.
    ${body}
  ENDMETHOD.
ENDCLASS.`;
}

const UNIT_ASSERT = `cl_abap_unit_assert=>assert_equals( act = 1 exp = sy-tabix ).`;

const missingAssertionOn = new UnitTestAssertionsConf();
missingAssertionOn.missingAssertion = true;
missingAssertionOn.cannotFail = false;
missingAssertionOn.assertStatement = false;

testRule([
  {abap: "parser error", cnt: 0},

  // reported
  {abap: missing(`DATA(lo_app) = zcl_foo=>factory( ) ##NEEDED.`), cnt: 1},
  {abap: missing(``), cnt: 1},
  {abap: missing(`" cl_abap_unit_assert=>fail( ).`), cnt: 1},
  {abap: missing(`DATA(lv_text) = |cl_abap_unit_assert=>fail( )|.`), cnt: 1},
  {abap: missing(`mo_foo->run( ).`), cnt: 1},
  {abap: missing(`mo_foo->check_authority( ).`), cnt: 1},
  {abap: missing(`IF zcl_foo=>check_is_number( '1' ) = abap_true.
    ENDIF.`), cnt: 1},
  {abap: missing(`DATA(lv_count) = lines( mo_foo->get_rows( ) ).`), cnt: 1},
  {abap: missing(`mo_foo->set_value( iv_assert = abap_true ).`), cnt: 1},
  {abap: missing(`TRY.
        mo_foo->run( ).
      CATCH cx_root.
    ENDTRY.`), cnt: 1},
  {abap: missing(`helper( ).`, SILENT_HELPER), cnt: 1},
  {abap: missing(`me->helper( ).`, SILENT_HELPER), cnt: 1},
  {abap: missing(`CALL METHOD helper.`, SILENT_HELPER), cnt: 1},
  {abap: missing(`ltcl_test=>static_helper( ).`, `METHOD static_helper.
  ENDMETHOD.`), cnt: 1},
  {abap: missing(`nested( ).`, `METHOD nested.
    helper( ).
  ENDMETHOD.
  METHOD helper.
    nested( ).
  ENDMETHOD.`), cnt: 1},
  {abap: missing(`base_helper( ).`, "", "INHERITING FROM ltcl_base", localClass("ltcl_base", "FOR TESTING", "RETURN.")), cnt: 1},
  {abap: missing(`super->base_helper( ).`, "", "INHERITING FROM ltcl_base", localClass("ltcl_base", "FOR TESTING", "RETURN.")), cnt: 1},
  {abap: missing(`lcl_other=>check( ).`, "", "", localClass("lcl_other", "", "RETURN.")), cnt: 1},
  // not FOR TESTING, so it is code under test
  {abap: missing(`lcl_other=>check( ).`, "", "", localClass("lcl_other", "", "RAISE EXCEPTION TYPE cx_foo.")), cnt: 1},
  {abap: missing(`lcl_other=>check( ).`, "", "", localClass("lcl_other", "", "ASSERT 1 = 2.")), cnt: 1},

  // direct assertions
  {abap: missing(`cl_abap_unit_assert=>assert_bound( mo_foo ).`), cnt: 0},
  {abap: missing(`cl_abap_unit_assert=>fail( ).`), cnt: 0},
  {abap: missing(`cl_abap_unit_assert=>abort( ).`), cnt: 0},
  {abap: missing(`cl_abap_unit_assert=>skip( 'not here' ).`), cnt: 0},
  {abap: missing(`cl_aunit_assert=>assert_bound( mo_foo ).`), cnt: 0},
  {abap: missing(`CALL METHOD cl_abap_unit_assert=>assert_bound EXPORTING act = mo_foo.`), cnt: 0},
  {abap: missing(`DATA(lv_failed) = cl_abap_unit_assert=>assert_bound( act = mo_foo quit = 0 ).`), cnt: 0},
  {abap: missing(`TRY.
        mo_foo->run( ).
        cl_abap_unit_assert=>fail( ).
      CATCH cx_root.
    ENDTRY.`), cnt: 0},
  {abap: missing(`RAISE EXCEPTION TYPE cx_foo.`), cnt: 0},
  {abap: missing(`DATA(lv_value) = COND i( WHEN mo_foo IS BOUND THEN 1 ELSE THROW cx_foo( ) ).`), cnt: 0},
  {abap: missing(`ASSERT mo_foo IS BOUND.`), cnt: 0},
  {abap: missing(`cl_abap_testdouble=>verify_expectations( mo_foo ).`), cnt: 0},

  // helpers
  {abap: missing(`helper( ).`, ASSERTING_HELPER), cnt: 0},
  {abap: missing(`me->helper( ).`, ASSERTING_HELPER), cnt: 0},
  {abap: missing(`CALL METHOD helper.`, ASSERTING_HELPER), cnt: 0},
  {abap: missing(`CALL METHOD me->helper.`, ASSERTING_HELPER), cnt: 0},
  {abap: missing(`DATA(lv_value) = mo_foo->run( helper( ) ).`, ASSERTING_HELPER), cnt: 0},
  {abap: missing(`ltcl_test=>static_helper( ).`, `METHOD static_helper.
    cl_abap_unit_assert=>fail( ).
  ENDMETHOD.`), cnt: 0},
  {abap: missing(`nested( ).`, `METHOD nested.
    helper( ).
  ENDMETHOD.
  ${ASSERTING_HELPER}`), cnt: 0},
  {abap: missing(`base_helper( ).`, "", "INHERITING FROM ltcl_base", localClass("ltcl_base", "", UNIT_ASSERT)), cnt: 0},
  {abap: missing(`super->base_helper( ).`, "", "INHERITING FROM ltcl_base", localClass("ltcl_base", "", UNIT_ASSERT)), cnt: 0},
  // unknown on the own class
  {abap: missing(`unknown( ).`, "", "INHERITING FROM zcl_void"), cnt: 0},
  {abap: missing(`me->unknown( ).`, "", "INHERITING FROM zcl_void"), cnt: 0},
  {abap: missing(`super->unknown( ).`, "", "INHERITING FROM zcl_void"), cnt: 0},
  {abap: missing(`CALL METHOD me->('HELPER').`, SILENT_HELPER), cnt: 0},

  // other classes
  {abap: missing(`zcl_test_assert=>equals( act = 1 exp = 2 ).`), cnt: 0},
  {abap: missing(`zcl_test_util=>assert_result( mo_foo ).`), cnt: 0},
  {abap: missing(`mo_foo->verify_calls( ).`), cnt: 0},
  {abap: missing(`helper( )->verify( ).`, SILENT_HELPER), cnt: 0},
  {abap: missing(`NEW zcl_assertion( mo_foo )->is_bound( ).`), cnt: 0},
  {abap: missing(`lcl_other=>check( ).`, "", "", localClass("lcl_other", "", UNIT_ASSERT)), cnt: 0},
  {abap: missing(`ltcl_other=>check( ).`, "", "", localClass("ltcl_other", "FOR TESTING", "RAISE EXCEPTION TYPE cx_foo.")), cnt: 0},

  // not tests
  {abap: missing(`cl_abap_unit_assert=>fail( ).`, SILENT_HELPER), cnt: 0},
  {abap: `CLASS ltcl_test DEFINITION ABSTRACT FOR TESTING.
  PRIVATE SECTION.
    METHODS test ABSTRACT FOR TESTING.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
ENDCLASS.`, cnt: 0},
], UnitTestAssertions, missingAssertionOn, "unit_test_assertions, missingAssertion on");

testRule([
  {abap: missing(`mo_foo->run( ).`), cnt: 0},
], UnitTestAssertions, undefined, "unit_test_assertions, missingAssertion is off by default");

describe("unit_test_assertions, missingAssertion with several objects", () => {
  function run(superBody: string, dependency: boolean) {
    const base = new MemoryFile("zcl_test_base.clas.abap", `CLASS zcl_test_base DEFINITION PUBLIC ABSTRACT FOR TESTING.
  PROTECTED SECTION.
    METHODS check.
ENDCLASS.
CLASS zcl_test_base IMPLEMENTATION.
  METHOD check.
    ${superBody}
  ENDMETHOD.
ENDCLASS.`);
    const cut = new MemoryFile("zcl_cut.clas.abap", `CLASS zcl_cut DEFINITION PUBLIC.
ENDCLASS.
CLASS zcl_cut IMPLEMENTATION.
ENDCLASS.`);
    const testclasses = new MemoryFile("zcl_cut.clas.testclasses.abap", `CLASS ltcl_test DEFINITION INHERITING FROM zcl_test_base FOR TESTING.
  PRIVATE SECTION.
    METHODS test_first FOR TESTING.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
  METHOD test_first.
    check( ).
  ENDMETHOD.
ENDCLASS.`);
    const reg = new Registry().addFiles([cut, testclasses]);
    if (dependency) {
      reg.addDependency(base);
    } else {
      reg.addFile(base);
    }
    reg.parse();
    const rule = new UnitTestAssertions();
    rule.setConfig(missingAssertionOn);
    return rule.initialize(reg).run(reg.getObject("CLAS", "ZCL_CUT")!);
  }

  it("global superclass, helper asserts", () => {
    expect(run("cl_abap_unit_assert=>fail( ).", false).length).to.equal(0);
  });

  it("global superclass, helper asserts nothing, message and position", () => {
    const issues = run("RETURN.", false);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Test method test_first asserts nothing");
    expect(issues[0].getFilename()).to.equal("zcl_cut.clas.testclasses.abap");
    expect(issues[0].getStart().getRow()).to.equal(6);
  });

  it("global superclass in a dependency, the method bodies are skipped, so the helper is unknown", () => {
    expect(run("", true).length).to.equal(0);
    expect(run("RETURN.", true).length).to.equal(0);
  });
});

describe("unit_test_assertions, global class", () => {
  const main = `CLASS zcl_cut DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_cut IMPLEMENTATION.
  METHOD run.
    ASSERT 1 = 1.
  ENDMETHOD.
ENDCLASS.`;

  const testclasses = `CLASS ltcl_test DEFINITION DEFERRED.
CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_helper DEFINITION FINAL.
  PUBLIC SECTION.
    CLASS-METHODS check.
ENDCLASS.

CLASS ltcl_helper IMPLEMENTATION.
  METHOD check.
    ASSERT 1 = 1.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA lv_count TYPE i.
    ASSERT lv_count = 0.
    cl_abap_unit_assert=>assert_equals( act = lv_count exp = lv_count ).
  ENDMETHOD.
ENDCLASS.`;

  it("reports in the test class only, with message and position", () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zcl_cut.clas.abap", main));
    reg.addFile(new MemoryFile("zcl_cut.clas.testclasses.abap", testclasses));
    reg.parse();
    const issues = new UnitTestAssertions().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(2);
    expect(issues[0].getFilename()).to.equal("zcl_cut.clas.testclasses.abap");
    expect(issues[0].getStart().getRow()).to.equal(21);
    expect(issues[0].getMessage()).to.contain("ASSERT");
    expect(issues[1].getStart().getRow()).to.equal(22);
    expect(issues[1].getMessage()).to.equal("Assertion cannot fail, act and exp are the same");
  });

  it("reports in a global FOR TESTING class", () => {
    const abap = `CLASS zcl_test_helper DEFINITION PUBLIC FINAL CREATE PUBLIC FOR TESTING.
  PUBLIC SECTION.
    CLASS-METHODS check IMPORTING iv_value TYPE i.
ENDCLASS.

CLASS zcl_test_helper IMPLEMENTATION.
  METHOD check.
    ASSERT iv_value > 0.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_test_helper.clas.abap", abap)).parse();
    const issues = new UnitTestAssertions().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
  });
});
