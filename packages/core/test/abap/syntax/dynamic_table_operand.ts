import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, PARAMETER-TABLE and EXCEPTION-TABLE take a data object", () => {

  it("error, CALL METHOD dynamic, PARAMETER-TABLE VALUE", () => {
    const issues = runProgram(`
DATA lo_obj TYPE REF TO object.
DATA lv_class TYPE string.
CALL METHOD (lv_class)=>('GET')
  PARAMETER-TABLE VALUE abap_parmbind_tab( ( name  = 'R'
                                             kind  = cl_abap_objectdescr=>receiving
                                             value = REF #( lo_obj ) ) ).`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("PARAMETER-TABLE expects a data object, not an expression");
  });

  it("error, CALL FUNCTION, EXCEPTION-TABLE VALUE", () => {
    const issues = runProgram(`
DATA lv_name TYPE string.
DATA lt_param TYPE abap_func_parmbind_tab.
CALL FUNCTION lv_name
  PARAMETER-TABLE lt_param
  EXCEPTION-TABLE VALUE abap_func_excpbind_tab( ( name = 'OTHERS' value = 99 ) ).`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("EXCEPTION-TABLE expects a data object, not an expression");
  });

  it("error, CALL METHOD dynamic, EXCEPTION-TABLE from a method call", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS exceptions RETURNING VALUE(r) TYPE abap_excpbind_tab.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD exceptions.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_param TYPE abap_parmbind_tab.
  CALL METHOD ('LCL')=>('RUN')
    PARAMETER-TABLE lt_param
    EXCEPTION-TABLE lcl=>exceptions( ).`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("EXCEPTION-TABLE expects a data object, not an expression");
  });

  it("ok, a variable, a field symbol, a dereference and a component", () => {
    const issues = runProgram(`
TYPES: BEGIN OF ty_call,
         param TYPE abap_parmbind_tab,
       END OF ty_call.
DATA lt_param TYPE abap_parmbind_tab.
DATA ls_call TYPE ty_call.
DATA lr_param TYPE REF TO abap_parmbind_tab.
DATA lt_exc TYPE abap_func_excpbind_tab.
FIELD-SYMBOLS <param> TYPE abap_parmbind_tab.
DATA lv_class TYPE string.
DATA lv_name TYPE string.
ASSIGN lt_param TO <param>.
CREATE DATA lr_param.
CALL METHOD (lv_class)=>('A') PARAMETER-TABLE lt_param.
CALL METHOD (lv_class)=>('B') PARAMETER-TABLE <param>.
CALL METHOD (lv_class)=>('C') PARAMETER-TABLE lr_param->*.
CALL METHOD (lv_class)=>('D') PARAMETER-TABLE ls_call-param.
CALL FUNCTION lv_name EXCEPTION-TABLE lt_exc.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

});
