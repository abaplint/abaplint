import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {ImportingReferenceEscapes} from "../../src/rules";
import {Issue} from "../../src/issue";

function findIssues(definition: string, implementation: string): readonly Issue[] {
  const abap = `CLASS zcl_refs DEFINITION PUBLIC.
  PUBLIC SECTION.
${definition}
ENDCLASS.
CLASS zcl_refs IMPLEMENTATION.
${implementation}
ENDCLASS.`;
  const reg = new Registry().addFile(new MemoryFile("zcl_refs.clas.abap", abap)).parse();
  return new ImportingReferenceEscapes().initialize(reg).run(reg.getFirstObject()!);
}

describe("rule, importing_reference_escapes", () => {

  it("component of an IMPORTING parameter, ASSIGN COMPONENT, returned", () => {
    const issues = findIssues(`
    METHODS component_of
      IMPORTING node          TYPE any
                name          TYPE string
      RETURNING VALUE(result) TYPE REF TO data.`, `
  METHOD component_of.
    ASSIGN COMPONENT name OF STRUCTURE node TO FIELD-SYMBOL(<component>).
    IF sy-subrc = 0.
      result = REF #( <component> ).
    ENDIF.
  ENDMETHOD.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("parameter result");
    expect(issues[0].getStart().getRow()).to.equal(14);
  });

  it("GET REFERENCE OF the parameter itself, EXPORTING", () => {
    const issues = findIssues(`
    METHODS get IMPORTING is_data TYPE any EXPORTING er_data TYPE REF TO data.`, `
  METHOD get.
    GET REFERENCE OF is_data INTO er_data.
  ENDMETHOD.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("parameter er_data");
  });

  it("component, CHANGING", () => {
    const issues = findIssues(`
    TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
    METHODS get IMPORTING is_data TYPE ty_s CHANGING cr_data TYPE REF TO data.`, `
  METHOD get.
    cr_data = REF #( is_data-a ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(1);
  });

  it("row of an imported table, LOOP ASSIGNING, EXPORTING", () => {
    const issues = findIssues(`
    METHODS keep IMPORTING it_tab TYPE string_table EXPORTING er_row TYPE REF TO data.`, `
  METHOD keep.
    LOOP AT it_tab ASSIGNING FIELD-SYMBOL(<row>).
      er_row = REF #( <row> ).
    ENDLOOP.
  ENDMETHOD.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("parameter er_row");
  });

  it("READ TABLE ASSIGNING, RETURNING", () => {
    const issues = findIssues(`
    METHODS first IMPORTING it_tab TYPE string_table RETURNING VALUE(rr_row) TYPE REF TO data.`, `
  METHOD first.
    READ TABLE it_tab INDEX 1 ASSIGNING FIELD-SYMBOL(<row>).
    rr_row = REF #( <row> ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(1);
  });

  it("not reported, kept in attributes", () => {
    const issues = findIssues(`
    DATA mr_row TYPE REF TO data.
    DATA mr_tab TYPE REF TO data.
    METHODS keep IMPORTING it_tab TYPE string_table.`, `
  METHOD keep.
    GET REFERENCE OF it_tab INTO mr_tab.
    READ TABLE it_tab INDEX 1 ASSIGNING FIELD-SYMBOL(<row>).
    me->mr_row = REF #( <row> ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, dynamic attribute of an imported object", () => {
    const issues = findIssues(`
    METHODS attri IMPORTING io_app TYPE REF TO object iv_name TYPE string RETURNING VALUE(rr_attri) TYPE REF TO data.`, `
  METHOD attri.
    FIELD-SYMBOLS <attri> TYPE any.
    ASSIGN io_app->(iv_name) TO <attri>.
    IF <attri> IS ASSIGNED.
      GET REFERENCE OF <attri> INTO rr_attri.
    ENDIF.
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("table expression row via ASSIGN", () => {
    const issues = findIssues(`
    METHODS first IMPORTING it_tab TYPE string_table RETURNING VALUE(rr_row) TYPE REF TO data.`, `
  METHOD first.
    ASSIGN it_tab[ 1 ] TO FIELD-SYMBOL(<row>).
    rr_row = REF #( <row> ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(1);
  });

  it("not reported, the reference stays in a local variable", () => {
    const issues = findIssues(`
    METHODS get IMPORTING is_data TYPE any.`, `
  METHOD get.
    DATA lr_data TYPE REF TO data.
    lr_data = REF #( is_data ).
    GET REFERENCE OF is_data INTO DATA(lr_inline).
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, IMPORTING by VALUE", () => {
    const issues = findIssues(`
    METHODS get IMPORTING VALUE(iv_value) TYPE string RETURNING VALUE(rr_value) TYPE REF TO string.`, `
  METHOD get.
    rr_value = REF #( iv_value ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, CHANGING as the source", () => {
    const issues = findIssues(`
    METHODS get CHANGING cs_data TYPE any RETURNING VALUE(rr_data) TYPE REF TO data.`, `
  METHOD get.
    rr_data = REF #( cs_data ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, through a data reference", () => {
    const issues = findIssues(`
    METHODS get IMPORTING ir_data TYPE REF TO data RETURNING VALUE(rr_data) TYPE REF TO data.`, `
  METHOD get.
    ASSIGN ir_data->* TO FIELD-SYMBOL(<data>).
    rr_data = REF #( <data> ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, field symbol reassigned to local data before", () => {
    const issues = findIssues(`
    METHODS get IMPORTING it_tab TYPE string_table RETURNING VALUE(rr_row) TYPE REF TO data.`, `
  METHOD get.
    DATA lt_copy TYPE string_table.
    FIELD-SYMBOLS <row> TYPE string.
    ASSIGN it_tab[ 1 ] TO <row>.
    lt_copy = it_tab.
    ASSIGN lt_copy[ 1 ] TO <row>.
    rr_row = REF #( <row> ).
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, the reference to a local copy", () => {
    const issues = findIssues(`
    METHODS get IMPORTING is_data TYPE any RETURNING VALUE(rr_data) TYPE REF TO data.`, `
  METHOD get.
    CREATE DATA rr_data LIKE is_data.
    ASSIGN rr_data->* TO FIELD-SYMBOL(<copy>).
    <copy> = is_data.
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });

  it("not reported, syntax error", () => {
    const issues = findIssues(`
    METHODS get IMPORTING is_data TYPE any RETURNING VALUE(rr_data) TYPE REF TO data.`, `
  METHOD get.
    rr_data = REF #( is_data ).
    unknown_variable = 2.
  ENDMETHOD.`);
    expect(issues.length).to.equal(0);
  });
});
