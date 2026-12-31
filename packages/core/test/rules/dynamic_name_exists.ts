import {expect} from "chai";
import {DynamicNameExists, DynamicNameExistsConf} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {Issue} from "../../src/issue";

const zclExists = `CLASS zcl_exists DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_exists IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;

const zifExists = `INTERFACE zif_exists PUBLIC.
ENDINTERFACE.`;

const zchar30 = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZCHAR30</ROLLNAME>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000030</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

function findIssues(abap: string, conf?: Partial<DynamicNameExistsConf>): readonly Issue[] {
  const reg = new Registry();
  reg.addFile(new MemoryFile("zcl_exists.clas.abap", zclExists));
  reg.addFile(new MemoryFile("zif_exists.intf.abap", zifExists));
  reg.addFile(new MemoryFile("zchar30.dtel.xml", zchar30));
  reg.addFile(new MemoryFile("zfoo.prog.abap", abap));
  reg.parse();
  const rule = new DynamicNameExists();
  rule.setConfig({...new DynamicNameExistsConf(), ...conf});
  rule.initialize(reg);
  return rule.run(reg.getObject("PROG", "ZFOO")!);
}

const tests: {abap: string, cnt: number}[] = [
  // reported
  {abap: `DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE ('ZCL_MISSING').`, cnt: 1},
  {abap: `DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE (\`ZCL_MISSING\`).`, cnt: 1},
  {abap: `CALL METHOD ('ZCL_MISSING')=>run.`, cnt: 1},
  {abap: `CALL METHOD (\`zcl_missing\`)=>('RUN').`, cnt: 1},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( 'ZIF_MISSING' ).`, cnt: 1},
  {abap: `DATA lo TYPE REF TO cl_abap_structdescr.
lo ?= cl_abap_structdescr=>describe_by_name( p_name = 'ZS_MISSING' ).`, cnt: 1},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
cl_abap_typedescr=>describe_by_name( EXPORTING p_name = 'ZS_MISSING' RECEIVING p_descr_ref = lo ).`, cnt: 1},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
CALL METHOD cl_abap_typedescr=>describe_by_name EXPORTING p_name = 'ZS_MISSING' RECEIVING p_descr_ref = lo.`, cnt: 1},
  {abap: `DATA lv_name TYPE string.
lv_name = cl_abap_typedescr=>describe_by_name( 'ZS_MISSING' )->get_relative_name( ).`, cnt: 1},
  {abap: `DATA lr TYPE REF TO data.
CREATE DATA lr TYPE ('ZS_MISSING').`, cnt: 1},
  {abap: `DATA lr TYPE REF TO data.
CREATE DATA lr TYPE REF TO ('ZCL_MISSING').`, cnt: 1},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( '\\CLASS=ZCL_MISSING' ).`, cnt: 1},
  {abap: `CONSTANTS lc_name TYPE string VALUE 'ZCL_MISSING'.
DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE (lc_name).`, cnt: 1},
  {abap: `CONSTANTS lc_name TYPE c LENGTH 30 VALUE 'ZIF_MISSING'.
DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( lc_name ).`, cnt: 1},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
TRY.
    lo = cl_abap_typedescr=>describe_by_name( 'ZIF_MISSING' ).
  CATCH cx_root.
ENDTRY.`, cnt: 1},
  {abap: `DATA lo TYPE REF TO object.
TRY.
    CREATE OBJECT lo TYPE ('ZCL_MISSING').
  CATCH cx_sy_zerodivide.
ENDTRY.`, cnt: 1},

  // not reported
  {abap: `DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE ('ZCL_EXISTS').`, cnt: 0},
  {abap: `DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE ('zcl_exists').`, cnt: 0},
  {abap: `CALL METHOD ('ZCL_EXISTS')=>run.`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( 'ZIF_EXISTS' ).`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( 'ZCHAR30' ).`, cnt: 0},
  {abap: `DATA lr TYPE REF TO data.
CREATE DATA lr TYPE ('ZCHAR30').`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( '\\INTERFACE=ZIF_EXISTS' ).`, cnt: 0},
  // outside the error namespace
  {abap: `DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE ('CL_SOMETHING').`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( 'MARA' ).`, cnt: 0},
  // variables, templates, paths
  {abap: `DATA lv_name TYPE string VALUE 'ZCL_MISSING'.
DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE (lv_name).`, cnt: 0},
  {abap: `DATA lv_suffix TYPE string.
DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( |ZCL_{ lv_suffix }| ).`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( 'ZCL_EXISTS=>TY_MISSING' ).`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( '\\PROGRAM=ZFOO\\CLASS=LCL_MISSING' ).`, cnt: 0},
  // local definitions
  {abap: `CLASS lcl_local DEFINITION.
ENDCLASS.
CLASS lcl_local IMPLEMENTATION.
ENDCLASS.
DATA lo TYPE REF TO object.
CREATE OBJECT lo TYPE ('LCL_LOCAL').`, cnt: 0},
  {abap: `TYPES ty_local TYPE i.
DATA lo TYPE REF TO cl_abap_typedescr.
lo = cl_abap_typedescr=>describe_by_name( 'TY_LOCAL' ).`, cnt: 0},
  // guarded
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
cl_abap_typedescr=>describe_by_name( EXPORTING p_name = 'ZS_MISSING' RECEIVING p_descr_ref = lo
  EXCEPTIONS type_not_found = 1 ).`, cnt: 0},
  {abap: `DATA lo TYPE REF TO cl_abap_typedescr.
CALL METHOD cl_abap_typedescr=>describe_by_name
  EXPORTING p_name = 'ZS_MISSING'
  RECEIVING p_descr_ref = lo
  EXCEPTIONS type_not_found = 1.`, cnt: 0},
  {abap: `DATA lo TYPE REF TO object.
TRY.
    CREATE OBJECT lo TYPE ('ZCL_MISSING').
  CATCH cx_sy_create_object_error.
ENDTRY.`, cnt: 0},
  {abap: `TRY.
    CALL METHOD ('ZCL_MISSING')=>run.
  CATCH cx_sy_dyn_call_illegal_class.
ENDTRY.`, cnt: 0},
  {abap: `DATA lr TYPE REF TO data.
TRY.
    CREATE DATA lr TYPE ('ZS_MISSING').
  CATCH cx_sy_create_data_error.
ENDTRY.`, cnt: 0},
];

describe("Rule: dynamic_name_exists", () => {
  tests.forEach((test, i) => {
    it(i + ": " + test.abap, () => {
      expect(findIssues(test.abap).length).to.equal(test.cnt);
    });
  });

  it("allowGuarded false, reports a guarded statement", () => {
    const abap = `DATA lo TYPE REF TO object.
TRY.
    CREATE OBJECT lo TYPE ('ZCL_MISSING').
  CATCH cx_sy_create_object_error.
ENDTRY.`;
    expect(findIssues(abap, {allowGuarded: false}).length).to.equal(1);
  });

  it("message names the missing object", () => {
    const issues = findIssues(`CALL METHOD ('zcl_missing')=>run.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Dynamic name \"ZCL_MISSING\" not found");
    expect(issues[0].getStart().getRow()).to.equal(1);
  });

  it("local class in a class pool", () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zcl_pool.clas.abap", `CLASS zcl_pool DEFINITION PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_pool IMPLEMENTATION.
  METHOD run.
    CONSTANTS lc_missing TYPE string VALUE 'LCL_MISSING'.
    DATA lo TYPE REF TO object.
    CREATE OBJECT lo TYPE ('LCL_HELPER').
    CREATE OBJECT lo TYPE (lc_missing).
  ENDMETHOD.
ENDCLASS.`));
    reg.addFile(new MemoryFile("zcl_pool.clas.locals_imp.abap", `CLASS lcl_helper DEFINITION.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.`));
    reg.parse();
    const rule = new DynamicNameExists();
    rule.initialize(reg);
    const issues = rule.run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Dynamic name \"LCL_MISSING\" not found");
  });
});
