import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {RapForbiddenStatement} from "../../src/rules";
import {testRule} from "./_utils";

const cls = (sup: string, method: string, body: string) => `CLASS lcl_impl DEFINITION INHERITING FROM ${sup}.
  PROTECTED SECTION.
    METHODS ${method} REDEFINITION.
ENDCLASS.
CLASS lcl_impl IMPLEMENTATION.
  METHOD ${method}.
    ${body}
  ENDMETHOD.
ENDCLASS.`;

const handler = (body: string) => cls("cl_abap_behavior_handler", "run", body);
const saver = (method: string, body: string) => cls("cl_abap_behavior_saver", method, body);

const forbidden = [
  "COMMIT WORK.",
  "COMMIT WORK AND WAIT.",
  "ROLLBACK WORK.",
  "COMMIT ENTITIES.",
  "COMMIT ENTITIES BEGIN.\n    COMMIT ENTITIES END.",
  "SUBMIT zreport AND RETURN.",
  "CALL TRANSACTION 'ZTRAN' WITH AUTHORITY-CHECK.",
  "LEAVE PROGRAM.",
  "LEAVE TO TRANSACTION 'ZTRAN'.",
  "LEAVE TO SCREEN 0.",
  "CALL SCREEN 100.",
  "CALL SELECTION-SCREEN 1000.",
  "SET SCREEN 0.",
  "SUPPRESS DIALOG.",
  "STOP.",
  "WRITE 'hello'.",
  "WRITE / 'hello'.",
  "MESSAGE 'hello' TYPE 'I'.",
  "MESSAGE e001(zmsg) WITH 'hello'.",
  "CALL FUNCTION 'Z_FUNC' IN BACKGROUND TASK.",
];

const allowed = [
  "COMMIT CONNECTION abc.",
  "ROLLBACK CONNECTION abc.",
  "ROLLBACK ENTITIES.",
  "WRITE sy-datum TO lv_text.",
  "MESSAGE e001(zmsg) INTO lv_text.",
  "MESSAGE e001(zmsg) WITH 'hello' INTO lv_text.",
  "MESSAGE e001(zmsg) RAISING error.",
  "CALL FUNCTION 'Z_FUNC'.",
  "CALL FUNCTION 'Z_FUNC' STARTING NEW TASK 'TASK'.",
  "CALL FUNCTION 'Z_FUNC' IN BACKGROUND UNIT lo_unit.",
  "CALL FUNCTION 'Z_FUNC' DESTINATION 'NONE'.",
  "MODIFY ENTITIES OF zbdef ENTITY ent DELETE FROM lt_keys.",
];

const update = "CALL FUNCTION 'Z_FUNC' IN UPDATE TASK.";

const tests = [
  {abap: "parser error.", cnt: 0},
  {abap: "COMMIT WORK.", cnt: 0},
  ...forbidden.map(f => ({abap: handler(f), cnt: 1})),
  ...forbidden.map(f => ({abap: saver("save", f), cnt: 1})),
  ...allowed.map(f => ({abap: handler(f), cnt: 0})),
  ...allowed.map(f => ({abap: saver("save", f), cnt: 0})),

  // IN UPDATE TASK depends on the phase
  {abap: handler(update), cnt: 1},
  {abap: saver("finalize", update), cnt: 1},
  {abap: saver("check_before_save", update), cnt: 1},
  {abap: saver("cleanup_finalize", update), cnt: 1},
  {abap: saver("save", update), cnt: 0},
  {abap: saver("save_modified", update), cnt: 0},
  {abap: saver("adjust_numbers", update), cnt: 0},

  // nested in control structures, several statements
  {abap: handler("IF sy-subrc = 0.\n COMMIT WORK.\n ELSE.\n ROLLBACK WORK.\n ENDIF."), cnt: 2},

  // other classes
  {abap: cls("cl_abap_behavior_event_handler", "run", "COMMIT ENTITIES."), cnt: 0},
  {abap: cls("zcl_other", "run", "COMMIT WORK."), cnt: 0},
  {abap: `CLASS lcl_plain DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS lcl_plain IMPLEMENTATION.
  METHOD run.
    COMMIT WORK.
  ENDMETHOD.
ENDCLASS.`, cnt: 0},

  // inherits via a local class, upper and lower case
  {abap: `CLASS lcl_base DEFINITION INHERITING FROM CL_ABAP_BEHAVIOR_HANDLER.
ENDCLASS.
CLASS lcl_base IMPLEMENTATION.
ENDCLASS.
${cls("LCL_BASE", "run", "COMMIT WORK.")}`, cnt: 1},

  // circular inheritance
  {abap: `CLASS lcl_base DEFINITION INHERITING FROM lcl_impl.
ENDCLASS.
${cls("lcl_base", "run", "COMMIT WORK.")}`, cnt: 0},
];

testRule(tests, RapForbiddenStatement);

describe("rap_forbidden_statement, several files", () => {
  const run = (files: {[name: string]: string}, name: string) => {
    const reg = new Registry();
    for (const f in files) {
      reg.addFile(new MemoryFile(f, files[f]));
    }
    reg.parse();
    return new RapForbiddenStatement().initialize(reg).run(reg.getObject("CLAS", name)!);
  };

  const pool = `CLASS zbp_test DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_test.
ENDCLASS.
CLASS zbp_test IMPLEMENTATION.
ENDCLASS.`;

  it("local classes of a behavior pool, definition and implementation in different includes", () => {
    const code = saver("save", "COMMIT WORK.");
    const split = code.indexOf("CLASS lcl_impl IMPLEMENTATION");
    const issues = run({
      "zbp_test.clas.abap": pool,
      "zbp_test.clas.locals_def.abap": code.substring(0, split),
      "zbp_test.clas.locals_imp.abap": code.substring(split),
    }, "ZBP_TEST");
    expect(issues.length).to.equal(1);
    expect(issues[0].getFilename()).to.equal("zbp_test.clas.locals_imp.abap");
    expect(issues[0].getMessage()).to.equal("COMMIT WORK is not allowed in a RAP behavior saver");
  });

  it("inherits via a global class", () => {
    const issues = run({
      "zcl_base.clas.abap": `CLASS zcl_base DEFINITION PUBLIC INHERITING FROM cl_abap_behavior_handler.
ENDCLASS.
CLASS zcl_base IMPLEMENTATION.
ENDCLASS.`,
      "zbp_test.clas.abap": pool,
      "zbp_test.clas.locals_imp.abap": cls("zcl_base", "run", "ROLLBACK WORK."),
    }, "ZBP_TEST");
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("ROLLBACK WORK is not allowed in a RAP behavior handler");
  });
});
