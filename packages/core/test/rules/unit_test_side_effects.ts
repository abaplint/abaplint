import {expect} from "chai";
import {UnitTestSideEffects, UnitTestSideEffectsConf} from "../../src/rules/unit_test_side_effects";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {testRule} from "./_utils";

function testClass(body: string, definition = "FOR TESTING DURATION SHORT RISK LEVEL HARMLESS"): string {
  return `CLASS ltcl_test DEFINITION FINAL ${definition}.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    TYPES: BEGIN OF ty_row,
             id TYPE i,
           END OF ty_row.
    DATA ls_row TYPE ty_row.
    DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    ${body}
  ENDMETHOD.
ENDCLASS.`;
}

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "INSERT zfoo FROM ls_row.", cnt: 0},

  // database writes, reported
  {abap: testClass(`INSERT zfoo FROM ls_row.`), cnt: 1},
  {abap: testClass(`INSERT INTO zfoo VALUES ls_row.`), cnt: 1},
  {abap: testClass(`INSERT zfoo FROM TABLE lt_rows.`), cnt: 1},
  {abap: testClass(`UPDATE zfoo SET id = 2 WHERE id = 1.`), cnt: 1},
  {abap: testClass(`UPDATE zfoo FROM ls_row.`), cnt: 1},
  {abap: testClass(`MODIFY zfoo FROM ls_row.`), cnt: 1},
  {abap: testClass(`MODIFY zfoo FROM TABLE lt_rows.`), cnt: 1},
  {abap: testClass(`DELETE FROM zfoo WHERE id = 1.`), cnt: 1},
  {abap: testClass(`DELETE zfoo FROM TABLE lt_rows.`), cnt: 1},
  {abap: testClass(`MODIFY ('ZFOO') FROM ls_row.`), cnt: 1},

  // LUW, reported
  {abap: testClass(`COMMIT WORK.`), cnt: 1},
  {abap: testClass(`COMMIT WORK AND WAIT.`), cnt: 1},
  {abap: testClass(`ROLLBACK WORK.`), cnt: 1},

  // submitAndRfc, reported
  {abap: testClass(`SUBMIT zfoo AND RETURN.`), cnt: 1},
  {abap: testClass(`CALL TRANSACTION 'SE38'.`), cnt: 1},
  {abap: testClass(`CALL FUNCTION 'Z_FOO' DESTINATION 'NONE'.`), cnt: 1},

  // internal tables and other statements, not reported
  {abap: testClass(`DELETE lt_rows WHERE id = 1.`), cnt: 0},
  {abap: testClass(`DELETE lt_rows INDEX 1.`), cnt: 0},
  {abap: testClass(`DELETE ADJACENT DUPLICATES FROM lt_rows.`), cnt: 0},
  {abap: testClass(`INSERT ls_row INTO TABLE lt_rows.`), cnt: 0},
  {abap: testClass(`MODIFY lt_rows FROM ls_row INDEX 1.`), cnt: 0},
  {abap: testClass(`MODIFY lt_rows FROM ls_row.`), cnt: 0},
  {abap: testClass(`SELECT * FROM zfoo INTO TABLE lt_rows.`), cnt: 0},
  {abap: testClass(`CALL FUNCTION 'Z_FOO'.`), cnt: 0},

  // not a test class, not reported
  {abap: testClass(`INSERT zfoo FROM ls_row.
    COMMIT WORK.`, "CREATE PUBLIC"), cnt: 0},

  // OSQL and CDS test environment, not reported
  {abap: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    CLASS-DATA go_environment TYPE REF TO if_osql_test_environment.
    CLASS-METHODS class_setup.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD class_setup.
    go_environment = cl_osql_test_environment=>create( VALUE #( ( 'ZFOO' ) ) ).
  ENDMETHOD.
  METHOD test.
    DATA ls_row TYPE zfoo.
    INSERT zfoo FROM ls_row.
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
  {abap: testClass(`DATA(lo_env) = cl_cds_test_environment=>create( 'ZFOO_CDS' ).
    MODIFY zfoo FROM ls_row.`), cnt: 0},

  // RISK LEVEL, reported with the default configuration
  {abap: testClass(`COMMIT WORK.`, "FOR TESTING DURATION SHORT RISK LEVEL DANGEROUS"), cnt: 1},
];

testRule(tests, UnitTestSideEffects);

const submitAndRfcOff = new UnitTestSideEffectsConf();
submitAndRfcOff.submitAndRfc = false;
testRule([
  {abap: testClass(`SUBMIT zfoo AND RETURN.`), cnt: 0},
  {abap: testClass(`CALL TRANSACTION 'SE38'.`), cnt: 0},
  {abap: testClass(`CALL FUNCTION 'Z_FOO' DESTINATION 'NONE'.`), cnt: 0},
  {abap: testClass(`COMMIT WORK.`), cnt: 1},
], UnitTestSideEffects, submitAndRfcOff, "unit_test_side_effects, submitAndRfc off");

const onlyHarmless = new UnitTestSideEffectsConf();
onlyHarmless.onlyRiskLevelHarmless = true;
testRule([
  {abap: testClass(`COMMIT WORK.`), cnt: 1},
  {abap: testClass(`COMMIT WORK.`, "FOR TESTING DURATION SHORT"), cnt: 1},
  {abap: testClass(`COMMIT WORK.`, "FOR TESTING DURATION SHORT RISK LEVEL CRITICAL"), cnt: 0},
  {abap: testClass(`COMMIT WORK.`, "FOR TESTING DURATION SHORT RISK LEVEL DANGEROUS"), cnt: 0},
], UnitTestSideEffects, onlyHarmless, "unit_test_side_effects, onlyRiskLevelHarmless");

describe("unit_test_side_effects, global class", () => {
  const main = `CLASS zcl_cut DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_cut IMPLEMENTATION.
  METHOD run.
    DELETE FROM zfoo WHERE id = 1.
    COMMIT WORK.
  ENDMETHOD.
ENDCLASS.`;

  const testclasses = `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_helper DEFINITION FINAL.
  PUBLIC SECTION.
    CLASS-METHODS cleanup.
ENDCLASS.

CLASS ltcl_helper IMPLEMENTATION.
  METHOD cleanup.
    DELETE FROM zfoo WHERE id = 1.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA ls_row TYPE zfoo.
    INSERT zfoo FROM ls_row.
    COMMIT WORK.
  ENDMETHOD.
ENDCLASS.`;

  it("reports in the test class only, with message and position", () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zcl_cut.clas.abap", main));
    reg.addFile(new MemoryFile("zcl_cut.clas.testclasses.abap", testclasses));
    reg.parse();
    const issues = new UnitTestSideEffects().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(2);
    expect(issues[0].getFilename()).to.equal("zcl_cut.clas.testclasses.abap");
    expect(issues[0].getStart().getRow()).to.equal(20);
    expect(issues[0].getMessage()).to.equal("Database table changed in a test class");
    expect(issues[1].getStart().getRow()).to.equal(21);
    expect(issues[1].getMessage()).to.equal("COMMIT in a test class");
  });

  it("reports in a global FOR TESTING class", () => {
    const abap = `CLASS zcl_test_helper DEFINITION PUBLIC FINAL CREATE PUBLIC FOR TESTING.
  PUBLIC SECTION.
    CLASS-METHODS cleanup.
ENDCLASS.

CLASS zcl_test_helper IMPLEMENTATION.
  METHOD cleanup.
    DELETE FROM zfoo WHERE id = 1.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_test_helper.clas.abap", abap)).parse();
    const issues = new UnitTestSideEffects().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
  });
});
