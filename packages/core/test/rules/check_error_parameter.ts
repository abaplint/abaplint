import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {CheckErrorParameter, CheckErrorParameterConf} from "../../src/rules";

const source = (body: string) => `DEFINE return_error.
  IF &1 IS BOUND.
    e_error = &1.
    RETURN.
  ENDIF.
END-OF-DEFINITION.
DEFINE read_text.
  me->read( ).
END-OF-DEFINITION.
INTERFACE lif.
  METHODS imeth EXPORTING e_error TYPE REF TO object.
ENDINTERFACE.
CLASS lcl_error DEFINITION.
ENDCLASS.
CLASS lcl_error IMPLEMENTATION.
ENDCLASS.
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING i_name TYPE string OPTIONAL
      EXPORTING e_text TYPE string e_error TYPE REF TO lcl_error RETURNING VALUE(r_val) TYPE i.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES am FOR lif~imeth.
    DATA error TYPE REF TO lcl_error.
    DATA self TYPE REF TO lcl.
    METHODS plain EXPORTING e_text TYPE string.
    METHODS read IMPORTING i_name TYPE string OPTIONAL EXPORTING e_text TYPE string e_error TYPE REF TO lcl_error.
    METHODS get IMPORTING i_name TYPE string OPTIONAL EXPORTING !e_error TYPE REF TO lcl_error RETURNING VALUE(r_val) TYPE i.
    METHODS obj EXPORTING e_error TYPE REF TO lcl_error RETURNING VALUE(r_val) TYPE REF TO lcl.
    CLASS-METHODS stat EXPORTING e_error TYPE REF TO lcl_error.
    METHODS code EXPORTING e_error TYPE i.
    METHODS run REDEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~imeth.
  ENDMETHOD.
  METHOD plain.
  ENDMETHOD.
  METHOD read.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
  METHOD obj.
  ENDMETHOD.
  METHOD stat.
  ENDMETHOD.
  METHOD code.
  ENDMETHOD.
  METHOD run.
    DATA l_error TYPE REF TO lcl_error.
    DATA l_text TYPE string.
    DATA l_int TYPE i.
    DATA l_object TYPE REF TO object.
${body}
  ENDMETHOD.
ENDCLASS.`;

function run(body: string, conf: Partial<CheckErrorParameterConf> = {parameterName: "^E_ERROR$"}): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", source(body))).parse();
  for (const issue of reg.findIssues()) {
    // the code of the tests must be valid
    if (["check_syntax", "parser_error", "unknown_types"].includes(issue.getKey())) {
      throw new Error(issue.getMessage() + ", row " + issue.getStart().getRow());
    }
  }
  const rule = new CheckErrorParameter();
  rule.setConfig(Object.assign(new CheckErrorParameterConf(), conf));
  return rule.initialize(reg).run(reg.getFirstObject()!).map(i => i.getMessage().split(" ")[0]);
}

const TEST = "IF l_error IS BOUND.\nRETURN.\nENDIF.";

const fine: {title: string, body: string}[] = [
  {title: "no error parameter", body: `plain( ).`},
  {title: "IS BOUND", body: `me->read( IMPORTING e_error = l_error ).\n${TEST}`},
  {title: "IS NOT BOUND", body: `me->read( IMPORTING e_error = l_error ).\nIF l_error IS NOT BOUND.\nENDIF.`},
  {title: "IS INITIAL", body: `me->read( IMPORTING e_error = l_error ).\nIF l_error IS INITIAL.\nENDIF.`},
  {title: "IS NOT INITIAL", body: `me->read( IMPORTING e_error = l_error ).\nIF l_error IS NOT INITIAL.\nENDIF.`},
  {title: "different case and escaped", body: `me->read( IMPORTING !E_ERROR = L_Error ).\n${TEST}`},
  {title: "part of the condition", body: `read( IMPORTING e_error = l_error ).\nIF l_int = 2 OR NOT ( l_error IS NOT BOUND ).\nENDIF.`},
  {title: "inline DATA", body: `read( IMPORTING e_error = DATA(l_inline) ).\nIF l_inline IS BOUND.\nENDIF.`},
  {title: "inline FINAL", body: `read( IMPORTING e_error = FINAL(l_inline) ).\nIF l_inline IS BOUND.\nENDIF.`},
  {title: "attribute", body: `read( IMPORTING e_error = me->error ).\nIF me->error IS BOUND.\nENDIF.`},
  {title: "comment in between", body: `read( IMPORTING e_error = l_error ).\n* comment\n${TEST}`},
  {title: "test in a macro", body: `read( IMPORTING e_error = l_error ).\nreturn_error l_error.\nl_int = 2.`},
  {title: "call in a macro", body: `read_text.\nl_int = 2.`},
  {title: "functional call", body: `l_int = 1 + get( IMPORTING e_error = l_error ).\n${TEST}`},
  {title: "chained calls", body: `obj( IMPORTING e_error = l_error )->read( IMPORTING e_error = DATA(l_second) ).
IF l_error IS BOUND OR l_second IS BOUND.\nENDIF.`},
  {title: "CALL METHOD", body: `CALL METHOD me->read IMPORTING e_error = l_error.\n${TEST}`},
  {title: "CALL METHOD with parentheses", body: `CALL METHOD me->read( IMPORTING e_error = l_error ).\n${TEST}`},
  {title: "PARAMETER-TABLE", body: `DATA l_parameters TYPE abap_parmbind_tab.\nCALL METHOD me->('READ') PARAMETER-TABLE l_parameters.`},
  {title: "dynamic call", body: `CALL METHOD me->('READ').\nl_int = 2.`},
  {title: "test after the branches", body: `IF l_int = 1.\nread( IMPORTING e_error = l_error ).\nELSE.
get( IMPORTING e_error = l_error ).\nENDIF.\n${TEST}`},
  {title: "test after CASE", body: `CASE l_int.\nWHEN 1.\nread( IMPORTING e_error = l_error ).\nWHEN OTHERS.
stat( IMPORTING e_error = l_error ).\nENDCASE.\n${TEST}`},
  {title: "test after TRY", body: `TRY.\nread( IMPORTING e_error = l_error ).\nCATCH cx_root.\nl_int = 2.\nENDTRY.\n${TEST}`},
  {title: "passed on, last statement", body: `read( IMPORTING e_error = e_error ).`},
  {title: "passed on, last statement of a branch", body: `IF l_int = 1.\nread( IMPORTING e_error = e_error ).\nELSE.\nl_int = 2.\nENDIF.`},
  {title: "passed on, RETURN", body: `read( IMPORTING e_error = e_error ).\nRETURN.`},
  {title: "passed on, RETURN with the call", body: `RETURN get( IMPORTING e_error = e_error ).`},
  {title: "own parameter, tested", body: `read( IMPORTING e_error = e_error ).\nIF e_error IS BOUND.\nRETURN.\nENDIF.\nl_int = 2.`},
];

const bad: {title: string, body: string, issues: string[]}[] = [
  {title: "no parameters", body: `me->read( ).`, issues: ["Take"]},
  {title: "single parameter", body: `me->read( l_text ).`, issues: ["Take"]},
  {title: "only EXPORTING", body: `me->read( i_name = l_text ).`, issues: ["Take"]},
  {title: "only another IMPORTING", body: `me->read( EXPORTING i_name = l_text IMPORTING e_text = l_text ).`, issues: ["Take"]},
  {title: "not taken, but the variable is tested", body: `me->read( ).\n${TEST}`, issues: ["Take"]},
  {title: "not taken in an expression", body: `l_int = 1 + get( ).`, issues: ["Take"]},
  {title: "not taken in a condition", body: `IF get( ) = 2.\nENDIF.`, issues: ["Take"]},
  {title: "not taken, static", body: `lcl=>stat( ).`, issues: ["Take"]},
  {title: "not taken, interface method", body: `lif~imeth( ).`, issues: ["Take"]},
  {title: "not taken, alias", body: `me->am( ).`, issues: ["Take"]},
  {title: "not taken, redefined method", body: `me->run( ).`, issues: ["Take"]},
  {title: "not taken, super", body: `super->run( ).`, issues: ["Take"]},
  {title: "not taken, chained calls", body: `obj( )->read( ).`, issues: ["Take", "Take"]},
  {title: "not taken, CALL METHOD", body: `CALL METHOD me->self->read.`, issues: ["Take"]},
  {title: "not taken, CALL METHOD EXPORTING", body: `CALL METHOD read EXPORTING i_name = l_text.`, issues: ["Take"]},
  {title: "not taken, CALL METHOD static", body: `CALL METHOD lcl=>stat.`, issues: ["Take"]},
  {title: "not tested", body: `read( IMPORTING e_error = l_error ).\nl_int = 2.`, issues: ["Test"]},
  {title: "not tested, last statement", body: `read( IMPORTING e_error = l_error ).`, issues: ["Test"]},
  {title: "not tested, CALL METHOD", body: `CALL METHOD read IMPORTING e_error = l_error.\nl_int = 2.`, issues: ["Test"]},
  {title: "tested too late", body: `read( IMPORTING e_error = l_error ).\nl_int = 2.\n${TEST}`, issues: ["Test"]},
  {title: "another variable is tested", body: `read( IMPORTING e_error = l_error ).\nIF l_text IS INITIAL.\nENDIF.`, issues: ["Test"]},
  {title: "another comparison", body: `read( IMPORTING e_error = l_error ).\nIF l_error = me->error.\nENDIF.`, issues: ["Test"]},
  {title: "tested in another branch only", body: `IF l_int = 1.\nread( IMPORTING e_error = l_error ).\nELSEIF l_error IS BOUND.
l_int = 3.\nENDIF.\nl_int = 2.`, issues: ["Test"]},
  {title: "end of a loop", body: `DO 2 TIMES.\nread( IMPORTING e_error = e_error ).\nENDDO.`, issues: ["Test"]},
  {title: "one of the chained calls is not tested", body: `obj( IMPORTING e_error = l_error )->read( IMPORTING e_error = DATA(l_second) ).
IF l_second IS BOUND.\nENDIF.`, issues: ["Test"]},
  {title: "chained statement", body: `CALL METHOD: me->read IMPORTING e_error = l_error, me->plain.\n${TEST}`, issues: ["Test"]},
  {title: "own parameter, not the last statement", body: `read( IMPORTING e_error = e_error ).\nl_int = 2.`, issues: ["Test"]},
  {title: "own parameter, RETURN with a value", body: `read( IMPORTING e_error = e_error ).\nRETURN 2.`, issues: ["Test"]},
];

describe("Rule: check_error_parameter", () => {

  for (const test of fine) {
    it("fine: " + test.title, () => {
      expect(run(test.body)).to.deep.equal([]);
    });
  }

  for (const test of bad) {
    it("reported: " + test.title, () => {
      expect(run(test.body)).to.deep.equal(test.issues);
    });
  }

  it("nothing is reported by default", () => {
    expect(run(`me->read( ).`, {})).to.deep.equal([]);
  });

  it("the name is a pattern", () => {
    expect(run(`me->read( ).`, {parameterName: "^E_FAILURE$"})).to.deep.equal([]);
    expect(run(`me->read( ).`, {parameterName: "error"})).to.deep.equal(["Take"]);
  });

  it("the type of the parameter", () => {
    const conf = {parameterName: "^E_ERROR$", parameterType: "^LCL_ERROR$"};
    expect(run(`me->read( ).`, conf)).to.deep.equal(["Take"]);
    expect(run(`me->code( ).`, conf)).to.deep.equal([]);
    expect(run(`lif~imeth( ).`, conf)).to.deep.equal([]);
    expect(run(`me->code( ).`)).to.deep.equal(["Take"]);
  });

  it("an unknown class as the type", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS read EXPORTING e_error TYPE REF TO cl_error.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD read.
  ENDMETHOD.
  METHOD run.
    read( ).
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const rule = new CheckErrorParameter();
    rule.setConfig(Object.assign(new CheckErrorParameterConf(), {parameterName: "^E_ERROR$", parameterType: "^CL_ERROR$"}));
    expect(rule.initialize(reg).run(reg.getFirstObject()!).length).to.equal(1);
  });

  it("messages and position", () => {
    const abap = source("me->read( ).\nme->read( IMPORTING e_error = l_error ).");
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const rule = new CheckErrorParameter();
    rule.setConfig(Object.assign(new CheckErrorParameterConf(), {parameterName: "^E_ERROR$"}));
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      `Take the error returned in parameter "e_error" of method "read"`,
      `Test the error returned in parameter "e_error" of method "read" in the next statement`,
    ]);
    expect(issues.map(i => i.getStart().getCol())).to.deep.equal([5, 21]);
  });

});
