import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {ReturningNotAssigned, ReturningNotAssignedConf} from "../../src/rules";
import {testRule} from "./_utils";

const cls = (type: string, body: string, addition = "") => `CLASS lcl_item DEFINITION.
ENDCLASS.
CLASS lcl_item IMPLEMENTATION.
ENDCLASS.
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS lcx_error DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS lcx_error IMPLEMENTATION.
ENDCLASS.
CLASS lcl_impl DEFINITION${addition}.
  PUBLIC SECTION.
    DATA mv_count TYPE i.
    METHODS other.
    METHODS fill CHANGING cv_value TYPE any.
    METHODS run IMPORTING iv_type TYPE string RETURNING VALUE(rv_result) TYPE ${type} RAISING lcx_error.
ENDCLASS.
CLASS lcl_impl IMPLEMENTATION.
  METHOD other.
    mv_count = 1.
  ENDMETHOD.
  METHOD fill.
    CLEAR cv_value.
  ENDMETHOD.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;

const value = (body: string) => cls("i", body);
const ref = (body: string) => cls("REF TO lcl_item", body);
const create = "CREATE OBJECT rv_result.";
const raise = "RAISE EXCEPTION TYPE lcx_error.";

const tests = [
  {abap: "parser error.", cnt: 0},

  // never assigned
  {abap: value("mv_count = 2."), cnt: 1},
  {abap: ref("mv_count = 2."), cnt: 1},
  {abap: value("IF iv_type = 'A'.\n mv_count = 2.\n RETURN.\n ENDIF."), cnt: 1},
  {abap: value("DATA lv_result TYPE i.\n lv_result = mv_count + 1."), cnt: 1},
  // mentioned
  {abap: value("rv_result = 2."), cnt: 0},
  {abap: value("RV_RESULT = 2."), cnt: 0},
  {abap: value("mv_count = 2.\n CLEAR rv_result."), cnt: 0},
  {abap: value("fill( CHANGING cv_value = rv_result )."), cnt: 0},
  {abap: value("IF iv_type = 'A'.\n rv_result = 2.\n ENDIF."), cnt: 0},
  // placeholders
  {abap: value(""), cnt: 0},
  {abap: value("RETURN."), cnt: 0},
  {abap: value("ASSERT 1 = 2."), cnt: 0},
  {abap: value(raise), cnt: 0},
  {abap: value("DATA lv_foo TYPE i.\n RETURN."), cnt: 0},
  {abap: value("other( )."), cnt: 0},
  // two calls are work
  {abap: value("other( ).\n other( )."), cnt: 1},
  // test classes
  {abap: cls("i", "mv_count = 2.", " FOR TESTING"), cnt: 0},
  // dynamic parts
  {abap: value("FIELD-SYMBOLS <lv_any> TYPE any.\n ASSIGN ('RV_RESULT') TO <lv_any>.\n <lv_any> = 2."), cnt: 0},

  // missing branch
  {abap: ref(`IF iv_type = 'A'.\n ${create}\n ELSEIF iv_type = 'B'.\n ${create}\n ENDIF.`), cnt: 1},
  {abap: ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n ENDCASE.`), cnt: 1},
  {abap: ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n RETURN.\n WHEN 'C'.\n ${raise}\n ENDCASE.`), cnt: 1},
  {abap: ref(`mv_count = 2.\n CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n ENDCASE.`), cnt: 1},
  // a branch for the other values, also if it is empty
  {abap: ref(`IF iv_type = 'A'.\n ${create}\n ELSEIF iv_type = 'B'.\n ${create}\n ELSE.\n ${raise}\n ENDIF.`), cnt: 0},
  {abap: ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n WHEN OTHERS.\n ENDCASE.`), cnt: 0},
  // only one branch, a lookup
  {abap: ref(`IF iv_type = 'A'.\n ${create}\n ENDIF.`), cnt: 0},
  {abap: ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n ENDCASE.`), cnt: 0},
  // a branch without assignment
  {abap: ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n WHEN 'C'.\n mv_count = 2.\n ENDCASE.`), cnt: 0},
  // assigned before
  {abap: ref(`${create}\n CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n ENDCASE.`), cnt: 0},
  // more statements after the branches
  {abap: ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n RETURN.\n WHEN 'B'.\n ${create}\n RETURN.\n ENDCASE.\n ${raise}`), cnt: 0},
  // values, an initial value is often intended
  {abap: value("CASE iv_type.\n WHEN 'A'.\n rv_result = 1.\n WHEN 'B'.\n rv_result = 2.\n ENDCASE."), cnt: 0},
];

testRule(tests, ReturningNotAssigned);

const missing = ref(`CASE iv_type.\n WHEN 'A'.\n ${create}\n WHEN 'B'.\n ${create}\n ENDCASE.`);

const noNever = new ReturningNotAssignedConf();
noNever.neverAssigned = false;
testRule([
  {abap: value("mv_count = 2."), cnt: 0},
  {abap: missing, cnt: 1},
], ReturningNotAssigned, noNever, "returning_not_assigned, neverAssigned = false");

const noBranch = new ReturningNotAssignedConf();
noBranch.missingBranch = false;
testRule([
  {abap: value("mv_count = 2."), cnt: 1},
  {abap: missing, cnt: 0},
], ReturningNotAssigned, noBranch, "returning_not_assigned, missingBranch = false");

describe("returning_not_assigned, message and position", () => {
  const run = (abap: string) => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    return new ReturningNotAssigned().initialize(reg).run(reg.getFirstObject()!);
  };

  it("never assigned, at METHOD", () => {
    const abap = value("mv_count = 2.");
    const issues = run(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`RETURNING parameter "rv_result" is never assigned`);
    expect(issues[0].getStart().getRow()).to.equal(abap.split("\n").findIndex(l => l.includes("METHOD run.")) + 1);
  });

  it("missing branch, at CASE", () => {
    const issues = run(missing);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("add WHEN OTHERS");
    expect(issues[0].getStart().getRow()).to.equal(missing.split("\n").findIndex(l => l.includes("CASE iv_type.")) + 1);
  });
});
