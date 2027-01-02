import {expect} from "chai";
import {Issue} from "../../../src/issue";
import {runMulti, runProgram} from "./_syntax_utils";

function runLocal(catches: string): Issue[] {
  return runProgram(`
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.

CLASS cx_static_check DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.

CLASS lcx_base DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_base IMPLEMENTATION.
ENDCLASS.

CLASS lcx_sub DEFINITION INHERITING FROM lcx_base.
ENDCLASS.
CLASS lcx_sub IMPLEMENTATION.
ENDCLASS.

CLASS lcx_subsub DEFINITION INHERITING FROM lcx_sub.
ENDCLASS.
CLASS lcx_subsub IMPLEMENTATION.
ENDCLASS.

CLASS lcx_other DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_other IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE i.
  TRY.
      lv = 1.
${catches}
  ENDTRY.`);
}

function runGlobal(catches: string): Issue[] {
  return runMulti([
    {filename: "cx_root.clas.abap", contents: `
CLASS cx_root DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`},
    {filename: "cx_static_check.clas.abap", contents: `
CLASS cx_static_check DEFINITION PUBLIC INHERITING FROM cx_root ABSTRACT CREATE PUBLIC.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.`},
    {filename: "zcx_base.clas.abap", contents: `
CLASS zcx_base DEFINITION PUBLIC INHERITING FROM cx_static_check CREATE PUBLIC.
ENDCLASS.
CLASS zcx_base IMPLEMENTATION.
ENDCLASS.`},
    {filename: "zcx_not_found.clas.abap", contents: `
CLASS zcx_not_found DEFINITION PUBLIC INHERITING FROM zcx_base CREATE PUBLIC.
ENDCLASS.
CLASS zcx_not_found IMPLEMENTATION.
ENDCLASS.`},
    {filename: "zcl_run.clas.abap", contents: `
CLASS zcl_run DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_run IMPLEMENTATION.
  METHOD run.
    TRY.
        run( ).
${catches}
    ENDTRY.
  ENDMETHOD.
ENDCLASS.`}]);
}

describe("syntax.ts, CATCH of a subclass after the CATCH of its superclass", () => {

  it("error, subclass after its direct superclass", () => {
    const issues = runLocal(`    CATCH lcx_base.
    CATCH lcx_sub.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_SUB after the CATCH of its superclass LCX_BASE");
  });

  it("error, subclass after a superclass two levels up", () => {
    const issues = runLocal(`    CATCH cx_static_check.
    CATCH lcx_sub.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_SUB after the CATCH of its superclass CX_STATIC_CHECK");
  });

  it("error, indirect subclass, BEFORE UNWIND, entry of a CATCH list", () => {
    const issues = runLocal(`    CATCH lcx_base.
    CATCH BEFORE UNWIND lcx_other lcx_subsub.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_SUBSUB after the CATCH of its superclass LCX_BASE");
  });

  it("error, subclass after cx_root, INTO", () => {
    const issues = runLocal(`    CATCH cx_root INTO DATA(lx).
    CATCH lcx_other INTO lx.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_OTHER after the CATCH of its superclass CX_ROOT");
  });

  it("error, global classes", () => {
    const issues = runGlobal(`      CATCH zcx_base.
      CATCH zcx_not_found.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of ZCX_NOT_FOUND after the CATCH of its superclass ZCX_BASE");
  });

  it("error, global class after a superclass two levels up", () => {
    const issues = runGlobal(`      CATCH cx_static_check.
      CATCH zcx_not_found.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of ZCX_NOT_FOUND after the CATCH of its superclass CX_STATIC_CHECK");
  });

  it("error, superclass before its subclass in one CATCH", () => {
    const issues = runLocal(`    CATCH lcx_base lcx_sub.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_SUB after the CATCH of its superclass LCX_BASE");
  });

  it("error, cx_root before a subclass in one CATCH, INTO DATA", () => {
    const issues = runLocal(`    CATCH cx_root lcx_sub INTO DATA(lx).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_SUB after the CATCH of its superclass CX_ROOT");
  });

  it("error, unrelated class between superclass and subclass in one CATCH", () => {
    const issues = runLocal(`    CATCH lcx_base lcx_other lcx_subsub.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of LCX_SUBSUB after the CATCH of its superclass LCX_BASE");
  });

  it("error, global classes in one CATCH", () => {
    const issues = runGlobal(`      CATCH zcx_base zcx_not_found.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("CATCH of ZCX_NOT_FOUND after the CATCH of its superclass ZCX_BASE");
  });

  it("ok, subclass before its superclass in one CATCH", () => {
    const issues = runLocal(`    CATCH lcx_subsub lcx_sub lcx_base INTO DATA(lx).
    CATCH cx_root.`);
    expect(issues.length).to.equal(0);
  });

  it("duplicate class in one CATCH is reported once, by the CATCH statement", () => {
    const issues = runLocal(`    CATCH lcx_base lcx_base.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Duplicate class name in CATCH: LCX_BASE");
  });

  it("ok, subclasses before their superclasses", () => {
    const issues = runLocal(`    CATCH lcx_subsub.
    CATCH lcx_sub.
    CATCH lcx_base.
    CATCH cx_static_check.
    CATCH cx_root.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, global classes in the right order", () => {
    const issues = runGlobal(`      CATCH zcx_not_found.
      CATCH zcx_base.
      CATCH cx_static_check.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, unrelated classes", () => {
    const issues = runLocal(`    CATCH lcx_other.
    CATCH lcx_sub.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, void classes", () => {
    const issues = runLocal(`    CATCH cx_sy_arithmetic_error.
    CATCH cx_sy_zerodivide.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, void class after a known class", () => {
    const issues = runLocal(`    CATCH cx_static_check.
    CATCH cx_sy_itab_line_not_found.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, superclass and subclass in different TRY blocks, nested TRY", () => {
    const issues = runLocal(`    CATCH lcx_base.
      TRY.
          lv = 2.
        CATCH lcx_sub.
      ENDTRY.`);
    expect(issues.length).to.equal(0);
  });

});

describe("syntax.ts, RAISING order, subclass before superclass", () => {

  const exceptions = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.

CLASS cx_static_check DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.

CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.

CLASS lcx_error IMPLEMENTATION.
ENDCLASS.

CLASS lcx_msg DEFINITION INHERITING FROM lcx_error.
ENDCLASS.

CLASS lcx_msg IMPLEMENTATION.
ENDCLASS.

CLASS lcx_other DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.

CLASS lcx_other IMPLEMENTATION.
ENDCLASS.
`;

  it("error, subclass after its superclass", () => {
    const abap = `${exceptions}
CLASS lcl_test DEFINITION.
  PUBLIC SECTION.
* subclass before superclass: expected OK
    METHODS ok
      RAISING
        lcx_msg
        lcx_error.
* subclass after its superclass: expected syntax error
    METHODS bad
      RAISING
        lcx_error
        lcx_msg.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD ok.
  ENDMETHOD.

  METHOD bad.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  TRY.
      NEW lcl_test( )->bad( ).
    CATCH lcx_error.
  ENDTRY.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(
      "The exception class LCX_MSG cannot be declared after its superclass LCX_ERROR in the RAISING clause");
    const expectedRow = abap.split("\n").lastIndexOf("        lcx_msg.") + 1;
    expect(issues[0].getStart().getRow()).to.equal(expectedRow);
  });

  it("error, interface method, RESUMABLE", () => {
    const issues = runProgram(`${exceptions}
INTERFACE lif.
  METHODS bad RAISING RESUMABLE(lcx_error) lcx_msg.
ENDINTERFACE.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("LCX_MSG cannot be declared after its superclass LCX_ERROR");
  });

  it("ok, unrelated and void classes", () => {
    const issues = runProgram(`${exceptions}
INTERFACE lif.
  METHODS run RAISING lcx_other lcx_error cx_sy_arithmetic_error cx_sy_zerodivide.
ENDINTERFACE.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

});
