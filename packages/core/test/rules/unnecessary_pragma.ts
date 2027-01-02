import {testRule, testRuleFix} from "./_utils";
import {UnnecessaryPragma, UnnecessaryPragmaConf} from "../../src/rules/unnecessary_pragma";
import {Registry} from "../../src";
import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";

async function findIssues(abap: string, filename?: string, conf?: UnnecessaryPragmaConf) {
  const reg = new Registry().addFile(new MemoryFile(filename || "zunn.prog.abap", abap));
  await reg.parseAsync();
  const rule = new UnnecessaryPragma();
  rule.setConfig(conf || {});
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

const tests = [
  {abap: `parser error`, cnt: 0},

  {abap: `*&---------------------------------------------------------------------*
*&  Include           ZSAMPLE
##INCL_OK`, cnt: 1, fix: true},

  {abap: `
    TRY.
      CATCH zcx_abapgit_exception ##no_handler.
        RETURN. "previous XML version or no IDoc segment
    ENDTRY.`, cnt: 1},

  {abap: `
    TRY.
      CATCH cx_sy_dyn_call_illegal_method ##NO_HANDLER.
* SICF might not be supported in some systems, assume this code is not called
    ENDTRY.`, cnt: 0},

  {abap: `
    TRY.
      CATCH zcx_abapgit_cancel ##NO_HANDLER.
        " Do nothing = gc_event_state-no_more_act
      CATCH zcx_abapgit_exception INTO lx_exception.
        ROLLBACK WORK.
        handle_error( lx_exception ).
    ENDTRY.`, cnt: 0},

  {abap: `
TRY.
CATCH zcx_abapgit_exception.                      "#EC NO_HANDLER
  cl_abap_unit_assert=>fail( ).
ENDTRY.`, cnt: 1},

  {abap: `
TRY.
CATCH zcx_abapgit_exception.
  cl_abap_unit_assert=>fail( ).
ENDTRY.`, cnt: 0},

  {abap: `WRITE 'hello' ##NO_TEXT.`, cnt: 0},
  {abap: `TABLES nast ##NEEDED.`, cnt: 0},
  {abap: `MESSAGE w125(zbar) WITH c_foo INTO message ##NO_TEXT.`, cnt: 1},
  {abap: `MESSAGE w125(zbar) WITH c_foo INTO message.`, cnt: 0},
  {abap: `MESSAGE w125(zbar) WITH c_foo INTO message ##NEEDED ##NO_TEXT.`, cnt: 2},

  {abap: `SELECT SINGLE * FROM tadir INTO @DATA(sdfs) ##SUBRC_OK.
" Checking sy-subrc is optional here`, cnt: 0},
  {abap: `SELECT SINGLE * FROM tadir INTO @DATA(sdfs) ##SUBRC_OK.
WRITE 'No sy-subrc check'.`, cnt: 0},
  {abap: `SELECT SINGLE * FROM tadir INTO @DATA(sdfs) ##SUBRC_OK.
IF sy-subrc_text IS INITIAL.
ENDIF.`, cnt: 0},
  {abap: `SELECT SINGLE * FROM tadir INTO @DATA(sdfs) ##SUBRC_OK.
CHECK sy-subrc IS INITIAL.`, cnt: 1},
  {abap: `SELECT SINGLE * FROM tadir INTO @DATA(sdfs) ##SUBRC_OK.
IF sy-subrc <> 0.
ENDIF.`, cnt: 1},
  {abap: `SELECT SINGLE * FROM tadir INTO @DATA(sdfs).
IF sy-subrc <> 0.
ENDIF.`, cnt: 0},
  {abap: `FORM entry USING return_code TYPE i us_screen   TYPE abap_bool ##NEEDED.
ENDFORM.`, cnt: 0},

  // pseudo comment, sy-subrc is checked
  {abap: `READ TABLE lt_tab INDEX 1 TRANSPORTING NO FIELDS. "#EC CI_SUBRC
IF sy-subrc <> 0.
ENDIF.`, cnt: 1, fix: true},
  {abap: `MODIFY ztab FROM ls_tab.   "#ec ci_subrc
IF sy-subrc <> 0.
ENDIF.`, cnt: 1, fix: true},
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC
* some comment
lv_subrc = sy-subrc.`, cnt: 1, fix: true},
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC some text
IF sy-subrc <> 0.
ENDIF.`, cnt: 1, fix: false},
  // ASSERT
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC
ASSERT sy-subrc = 0.`, cnt: 0},
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC
* some comment
ASSERT sy-subrc = 0.`, cnt: 0},
  // not checked
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC
WRITE 'hello'.
IF sy-subrc <> 0.
ENDIF.`, cnt: 0},
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC`, cnt: 0},
  // other comments
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_NOFIELD
IF sy-subrc <> 0.
ENDIF.`, cnt: 0},
  {abap: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC_FOO
IF sy-subrc <> 0.
ENDIF.`, cnt: 0},
  {abap: `MODIFY ztab FROM ls_tab.
"#EC CI_SUBRC
IF sy-subrc <> 0.
ENDIF.`, cnt: 0},
  // macro
  {abap: `DEFINE _modify.
  MODIFY ztab FROM &1. "#EC CI_SUBRC
  IF sy-subrc <> 0.
ENDIF.
END-OF-DEFINITION.`, cnt: 0},
];

testRule(tests, UnnecessaryPragma);

const fixes = [
  {input: `MODIFY ztab FROM ls_tab.   "#EC CI_SUBRC
IF sy-subrc <> 0.
ENDIF.`, output: `MODIFY ztab FROM ls_tab.
IF sy-subrc <> 0.
ENDIF.`},
  {input: `MODIFY ztab FROM ls_tab. "#EC CI_SUBRC "#EC CI_GENBUFF
IF sy-subrc <> 0.
ENDIF.`, output: `MODIFY ztab FROM ls_tab. "#EC CI_GENBUFF
IF sy-subrc <> 0.
ENDIF.`},
  {input: `MODIFY ztab FROM ls_tab. "#EC CI_NOFIRST "#EC CI_SUBRC
IF sy-subrc <> 0.
ENDIF.`, output: `MODIFY ztab FROM ls_tab. "#EC CI_NOFIRST
IF sy-subrc <> 0.
ENDIF.`},
  {input: `MODIFY ztab FROM ls_tab. "#EC CI_NOFIRST "#EC CI_SUBRC "#EC CI_GENBUFF
IF sy-subrc <> 0.
ENDIF.`, output: `MODIFY ztab FROM ls_tab. "#EC CI_NOFIRST "#EC CI_GENBUFF
IF sy-subrc <> 0.
ENDIF.`},
];

testRuleFix(fixes, UnnecessaryPragma);

describe("Rule: unnecessary_pragma", () => {

  it("NO_TEXT added by SE24, one issue in default config", async () => {
    const abap = `
CLASS zcl_unn DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS gc_type TYPE i VALUE 3 ##NO_TEXT.
ENDCLASS.
CLASS zcl_unn IMPLEMENTATION.
ENDCLASS.`;
    const issues = await findIssues(abap, "zcl_unn.clas.abap");
    expect(issues.length).to.equal(1);
  });

  it("NO_TEXT added by SE24, one issue in default config", async () => {
    const abap = `
CLASS zcl_unn DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS gc_type TYPE i VALUE 3 ##NO_TEXT.
ENDCLASS.
CLASS zcl_unn IMPLEMENTATION.
ENDCLASS.`;
    const issues = await findIssues(abap, "zcl_unn.clas.abap", {allowNoTextGlobal: true});
    expect(issues.length).to.equal(0);
  });

  it("Skip macros", async () => {
    const abap = `
REPORT zfoobar.

define unnecessary_pragma.
  try.
    catch cx_root.                                    "#EC NO_HANDLER
  endtry.
end-of-definition.`;
    const issues = await findIssues(abap, "zfoobar.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("BEGIN DATA", async () => {
    const abap = `
DATA: BEGIN OF blah ##NEEDED,
          test  TYPE string,
          test2 TYPE string,
        END OF blah.`;
    const issues = await findIssues(abap, "zfoobar.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("nothing after", async () => {
    const abap = `
SELECT name1, upper( name1 ) as upper
  FROM ardc
  WHERE length( name ) = 1
  INTO TABLE @DATA(itab)
  UP TO 10 ROWS  ##SUBRC_OK.`;
    const issues = await findIssues(abap, "zfoobar.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("CLASS DATA", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA sv_var TYPE string ##NEEDED.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = await findIssues(abap, "zfoobar.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("BEGIN CONSTANTS", async () => {
    const abap = `
CONSTANTS: BEGIN OF c_pragma_test ##NEEDED,
             test TYPE string VALUE 'test',
             test2 TYPE string VALUE 'test2',
           END OF c_pragma_test.`;
    const issues = await findIssues(abap, "zfoobar.prog.abap");
    expect(issues.length).to.equal(0);
  });

});
