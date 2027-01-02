import {expect} from "chai";
import {DynamicCallParameterType} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {testRule} from "./_utils";

const lcl = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS c_class TYPE c LENGTH 3 VALUE 'LCL'.
    CONSTANTS c_method TYPE string VALUE \`RUN\`.
    CLASS-METHODS run
      IMPORTING iv_text  TYPE string
                iv_any   TYPE any OPTIONAL
      EXPORTING ev_count TYPE i
      CHANGING  cv_text  TYPE string OPTIONAL.
    METHODS calc RETURNING VALUE(rv_value) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
  METHOD calc.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_c10 TYPE c LENGTH 10.
  DATA lv_string TYPE string.
  DATA lv_count TYPE i.
  DATA lv_p TYPE p LENGTH 8.
  DATA lv_name TYPE string.
  DATA lt_ints TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lo_obj TYPE REF TO lcl.
`;

const tests = [
  {abap: "parser error.", cnt: 0},

  // a c10 for a string formal
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_c10.`, cnt: 1},
  {abap: lcl + "  CALL METHOD (`LCL`)=>(`RUN`) EXPORTING iv_text = lv_c10.", cnt: 1},
  {abap: lcl + `  CALL METHOD lcl=>('RUN') EXPORTING iv_text = lv_c10.`, cnt: 1},
  {abap: lcl + `  CALL METHOD ('LCL')=>run EXPORTING iv_text = lv_c10.`, cnt: 1},
  // a constant of a class is a field chain of more than one part, left out
  {abap: lcl + `  CALL METHOD (lcl=>c_class)=>(lcl=>c_method) EXPORTING iv_text = lv_c10.`, cnt: 0},
  // a parameter the method does not have
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_string iv_other = lv_string.`, cnt: 1},
  // IMPORTING, CHANGING and RECEIVING
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_string IMPORTING ev_count = lv_p.`, cnt: 1},
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_string CHANGING cv_text = lv_c10.`, cnt: 1},
  {abap: lcl + `  CREATE OBJECT lo_obj.
  CALL METHOD lo_obj->('CALC') RECEIVING rv_value = lt_ints.`, cnt: 1},
  {abap: lcl + `  CREATE OBJECT lo_obj.
  CALL METHOD lo_obj->('CALC') RECEIVING rv_other = lv_count.`, cnt: 1},

  // compatible
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN')
    EXPORTING iv_text = lv_string iv_any = lv_c10
    IMPORTING ev_count = lv_count
    CHANGING cv_text = lv_name.`, cnt: 0},
  {abap: lcl + `  CREATE OBJECT lo_obj.
  CALL METHOD lo_obj->('CALC') RECEIVING rv_value = lv_count.`, cnt: 0},
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_string IMPORTING ev_count = DATA(lv_inline).`, cnt: 0},
  // a literal as actual parameter
  {abap: lcl + `  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = 'abc'.`, cnt: 0},
  // names not known when the program is compiled
  {abap: lcl + `  lv_name = 'LCL'.
  CALL METHOD (lv_name)=>('RUN') EXPORTING iv_text = lv_c10.`, cnt: 0},
  {abap: lcl + `  lv_name = 'RUN'.
  CALL METHOD ('LCL')=>(lv_name) EXPORTING iv_text = lv_c10.`, cnt: 0},
  // a class or method that is not known
  {abap: lcl + `  CALL METHOD ('CL_NOT_HERE')=>('RUN') EXPORTING iv_text = lv_c10.`, cnt: 0},
  {abap: lcl + `  CALL METHOD ('LCL')=>('NOT_HERE') EXPORTING iv_text = lv_c10.`, cnt: 0},
  // PARAMETER-TABLE
  {abap: lcl + `  DATA lt_params TYPE abap_parmbind_tab.
  CALL METHOD ('LCL')=>('RUN') PARAMETER-TABLE lt_params.`, cnt: 0},
];

const refs = `INTERFACE lif.
ENDINTERFACE.
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    METHODS inherited IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD inherited.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.
CLASS lcl_other DEFINITION.
ENDCLASS.
CLASS lcl_other IMPLEMENTATION.
ENDCLASS.
CLASS lcl_call DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take
      IMPORTING io_super TYPE REF TO lcl_super OPTIONAL
                io_intf  TYPE REF TO lif OPTIONAL
                iv_text  TYPE string OPTIONAL
      EXPORTING eo_sub   TYPE REF TO lcl_sub.
    METHODS inside IMPORTING iv_string TYPE string.
    METHODS text RETURNING VALUE(rv_text) TYPE string.
    METHODS count RETURNING VALUE(rv_count) TYPE i.
ENDCLASS.
CLASS lcl_call IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD text.
  ENDMETHOD.
  METHOD count.
  ENDMETHOD.
  METHOD inside.
    DATA lv_c10 TYPE c LENGTH 10.
    $INSIDE$
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_super TYPE REF TO lcl_super.
  DATA lo_sub TYPE REF TO lcl_sub.
  DATA lo_other TYPE REF TO lcl_other.
  DATA lo_call TYPE REF TO lcl_call.
  DATA lv_c10 TYPE c LENGTH 10.
  DATA lv_string TYPE string.
`;

const report = (code: string) => refs.replace("$INSIDE$", "") + "  " + code;
const inside = (code: string) => refs.replace("$INSIDE$", code);

const referenceTests = [
  // references to local classes and interfaces
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING io_super = lo_super.`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING io_super = lo_sub.`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING io_super = lo_other.`), cnt: 1},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING io_intf = lo_sub.`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING io_intf = lo_other.`), cnt: 1},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') IMPORTING eo_sub = lo_super.`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') IMPORTING eo_sub = lo_other.`), cnt: 1},
  // an inherited method
  {abap: report(`CALL METHOD lo_sub->('INHERITED') EXPORTING iv_text = lv_c10.`), cnt: 1},
  {abap: report(`CALL METHOD lo_sub->('INHERITED') EXPORTING iv_text = lv_string.`), cnt: 0},
  // a method of the class the call is in
  {abap: inside(`CALL METHOD ('TAKE') EXPORTING iv_text = lv_c10.`), cnt: 1},
  {abap: inside(`CALL METHOD ('TAKE') EXPORTING iv_text = iv_string.`), cnt: 0},
  {abap: inside(`CALL METHOD me->('TAKE') EXPORTING iv_text = lv_c10.`), cnt: 1},
  // expressions as actual parameters
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_text = lo_call->text( ).`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_text = lo_call->count( ).`), cnt: 1},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_text = lv_c10 && lv_string.`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_text = |{ lv_c10 }|.`), cnt: 0},
  // a calculation is accepted for a string, as in a static call
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_text = lo_call->count( ) + 1.`), cnt: 0},
  // the type is not known, the name is still checked
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_text = lv_c10(4).`), cnt: 0},
  {abap: report(`CALL METHOD ('LCL_CALL')=>('TAKE') EXPORTING iv_other = lv_c10(4).`), cnt: 1},
];

testRule([...tests, ...referenceTests], DynamicCallParameterType);

describe("Rule dynamic_call_parameter_type, messages", () => {

  it("message and position", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  CONSTANTS lc_class TYPE c LENGTH 3 VALUE 'LCL'.
  CONSTANTS lc_method TYPE string VALUE \`RUN\`.
  DATA lv_c10 TYPE c LENGTH 10.
  CALL METHOD (lc_class)=>(lc_method) EXPORTING iv_text = lv_c10 iv_x = lv_c10.`;
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new DynamicCallParameterType().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(2);
    expect(issues[0].getMessage()).to.equal(
      `Parameter "IV_TEXT" of method "RUN" is not type compatible, the dynamic call raises CX_SY_DYN_CALL_ILLEGAL_TYPE`);
    expect(issues[0].getStart().getRow()).to.equal(14);
    expect(issues[0].getStart().getCol()).to.equal(49);
    expect(issues[1].getMessage()).to.equal(
      `Method "RUN" has no importing parameter "IV_X", the dynamic call raises an exception`);
  });

  it("a global class", () => {
    const clas = `CLASS zcl_dyn DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS zcl_dyn IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
    const prog = `DATA lv_c10 TYPE c LENGTH 10.
CALL METHOD ('ZCL_DYN')=>('RUN') EXPORTING iv_text = lv_c10.`;
    const reg = new Registry()
      .addFile(new MemoryFile("zcl_dyn.clas.abap", clas))
      .addFile(new MemoryFile("zfoo.prog.abap", prog))
      .parse();
    const issues = new DynamicCallParameterType().initialize(reg).run(reg.getObject("PROG", "ZFOO")!);
    expect(issues.length).to.equal(1);
  });

});
