import {expect} from "chai";
import {ClearExportingParameters, ClearExportingParametersConf} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {Issue} from "../../src/issue";
import {SyntaxLogic} from "../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../src/objects/_abap_object";

async function runFiles(files: MemoryFile[], config?: ClearExportingParametersConf): Promise<Issue[]> {
  const reg = new Registry();
  for (const file of files) {
    reg.addFile(file);
  }
  await reg.parseAsync();
  const rule = new ClearExportingParameters();
  if (config) {
    rule.setConfig(config);
  }
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

async function runSingle(abap: string, config?: ClearExportingParametersConf): Promise<Issue[]> {
  return runFiles([new MemoryFile("zcl_foo.clas.abap", abap)], config);
}

function wrap(body: string, definition = "METHODS foo EXPORTING ev_result TYPE i."): string {
  return `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    ${definition}
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD foo.
${body}
  ENDMETHOD.
ENDCLASS.`;
}

function wrapFunctionModule(body: string, passByValue = false, globalParameters = false): MemoryFile[] {
  const reference = passByValue ? "" : "<REFERENCE>X</REFERENCE>";
  const globalFlag = globalParameters ? "<GLOBAL_FLAG>X</GLOBAL_FLAG>" : "";
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
  <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
      <AREAT>test</AREAT>
      <FUNCTIONS>
        <item>
          <FUNCNAME>ZFOO</FUNCNAME>
          ${globalFlag}
          <EXPORT>
            <RSEXP>
              <PARAMETER>EV_RESULT</PARAMETER>
              ${reference}
              <TYP>I</TYP>
            </RSEXP>
          </EXPORT>
        </item>
      </FUNCTIONS>
    </asx:values>
  </asx:abap>
</abapGit>`;
  return [
    new MemoryFile("zfoo.fugr.xml", xml),
    new MemoryFile("zfoo.fugr.saplzfoo.abap", "FUNCTION-POOL zfoo."),
    new MemoryFile("zfoo.fugr.zfoo.abap", `FUNCTION zfoo.
${body}
ENDFUNCTION.`),
  ];
}

describe("Rule: clear_exporting_parameters", () => {

  it("parser error, no issues", async () => {
    const issues = await runSingle("parser error.");
    expect(issues.length).to.equal(0);
  });

  it("read before write (self assignment), issue", async () => {
    const issues = await runSingle(wrap("    ev_result = ev_result + 1."));
    expect(issues.length).to.equal(1);
  });

  it("read in earlier statement, issue", async () => {
    const issues = await runSingle(wrap("    DATA(lv_copy) = ev_result.\n    ev_result = lv_copy + 1."));
    expect(issues.length).to.equal(1);
  });

  it("CLEAR before read, no issue", async () => {
    const issues = await runSingle(wrap("    CLEAR ev_result.\n    ev_result = ev_result + 1."));
    expect(issues.length).to.equal(0);
  });

  it("write before read, no issue", async () => {
    const issues = await runSingle(wrap("    ev_result = 1.\n    ev_result = ev_result + 1."));
    expect(issues.length).to.equal(0);
  });

  it("IS SUPPLIED check, no issue", async () => {
    const issues = await runSingle(wrap("    IF ev_result IS SUPPLIED.\n      ev_result = 1.\n    ENDIF."));
    expect(issues.length).to.equal(0);
  });

  it("IS REQUESTED check, no issue", async () => {
    const issues = await runSingle(wrap("    IF ev_result IS REQUESTED.\n      ev_result = 1.\n    ENDIF."));
    expect(issues.length).to.equal(0);
  });

  it("GET REFERENCE OF, no issue", async () => {
    const issues = await runSingle(wrap("    GET REFERENCE OF ev_result INTO DATA(lr_ref).\n    lr_ref->* = 1."));
    expect(issues.length).to.equal(0);
  });

  it("ASSIGN to field symbol, no issue", async () => {
    const issues = await runSingle(wrap("    ASSIGN ev_result TO FIELD-SYMBOL(<lv_val>).\n    <lv_val> = 1."));
    expect(issues.length).to.equal(0);
  });

  it("read before GET REFERENCE OF, issue", async () => {
    const issues = await runSingle(wrap("    DATA(lv_copy) = ev_result.\n    GET REFERENCE OF ev_result INTO DATA(lr_ref).\n    lr_ref->* = lv_copy."));
    expect(issues.length).to.equal(1);
  });

  it("IS NOT SUPPLIED check, no issue", async () => {
    const issues = await runSingle(wrap("    IF ev_result IS NOT SUPPLIED.\n      RETURN.\n    ENDIF.\n    ev_result = 1."));
    expect(issues.length).to.equal(0);
  });

  it("IS SUPPLIED but read afterwards, issue", async () => {
    const issues = await runSingle(wrap("    IF ev_result IS SUPPLIED.\n    ENDIF.\n    ev_result = ev_result + 1."));
    expect(issues.length).to.equal(1);
  });

  it("plain assignment only, no issue", async () => {
    const issues = await runSingle(wrap("    ev_result = 1."));
    expect(issues.length).to.equal(0);
  });

  it("cast assignment before read, no issue", async () => {
    const def = `DATA mo_insert TYPE REF TO object.
    METHODS foo EXPORTING eo_insert TYPE REF TO object.`;
    const body = `    eo_insert ?= mo_insert.
    ASSERT eo_insert IS BOUND.`;
    const issues = await runSingle(wrap(body, def));
    expect(issues.length).to.equal(0);
  });

  it("statement lookup considers the include filename", async () => {
    const testclasses = `CLASS ltcl_test DEFINITION FOR TESTING.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
  METHOD test.

    DATA(lv_value) =
      1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9.
  ENDMETHOD.
ENDCLASS.`;
    const main = wrap(`    eo_insert ?= mo_insert.
    ASSERT eo_insert IS BOUND.`, `DATA mo_insert TYPE REF TO object.
    METHODS foo EXPORTING eo_insert TYPE REF TO object.`);
    const issues = await runFiles([
      new MemoryFile("zcl_foo.clas.testclasses.abap", testclasses),
      new MemoryFile("zcl_foo.clas.abap", main),
    ]);
    expect(issues.length).to.equal(0);
  });

  it("never touched, no issue (handled by unused_variables)", async () => {
    const issues = await runSingle(wrap("    RETURN."));
    expect(issues.length).to.equal(0);
  });

  it("pass by value, no issue", async () => {
    const def = "METHODS foo EXPORTING VALUE(ev_result) TYPE i.";
    const issues = await runSingle(wrap("    ev_result = ev_result + 1.", def));
    expect(issues.length).to.equal(0);
  });

  it("pass by value declared in interface, no issue", async () => {
    const intf = `INTERFACE zif_foo PUBLIC.
  METHODS foo EXPORTING VALUE(ev_result) TYPE i.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foo.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD zif_foo~foo.
    ev_result = ev_result + 1.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFiles([
      new MemoryFile("zif_foo.intf.abap", intf),
      new MemoryFile("zcl_foo.clas.abap", clas),
    ]);
    await reg.parseAsync();

    const rule = new ClearExportingParameters().initialize(reg);
    const issues = rule.run(reg.getObject("CLAS", "ZCL_FOO")!);
    expect(issues.length).to.equal(0);
  });

  it("function module exporting parameter read before write, issue", async () => {
    const issues = await runFiles(wrapFunctionModule("  ev_result = ev_result + 1."));
    expect(issues.length).to.equal(1);
  });

  it("function module exporting parameter cleared before read, no issue", async () => {
    const issues = await runFiles(wrapFunctionModule(`  CLEAR ev_result.
  ev_result = ev_result + 1.`));
    expect(issues.length).to.equal(0);
  });

  it("function module exporting parameter passed by value, no issue", async () => {
    const issues = await runFiles(wrapFunctionModule("  ev_result = ev_result + 1.", true));
    expect(issues.length).to.equal(0);
  });

  it("function module global exporting parameter read before write, issue", async () => {
    const issues = await runFiles(wrapFunctionModule("  ev_result = ev_result + 1.", false, true));
    expect(issues.length).to.equal(1);
  });

  it("importing parameter, no issue", async () => {
    const def = "METHODS foo IMPORTING iv_input TYPE i EXPORTING ev_result TYPE i.";
    const issues = await runSingle(wrap("    ev_result = iv_input.", def));
    expect(issues.length).to.equal(0);
  });

  it("changing parameter, no issue", async () => {
    const def = "METHODS foo CHANGING cv_value TYPE i.";
    const issues = await runSingle(wrap("    cv_value = cv_value + 1.", def));
    expect(issues.length).to.equal(0);
  });

  it("skipNames config, no issue", async () => {
    const config = new ClearExportingParametersConf();
    config.skipNames = ["ev_result"];
    const issues = await runSingle(wrap("    ev_result = ev_result + 1."), config);
    expect(issues.length).to.equal(0);
  });

  it("read in nested control structure, issue", async () => {
    const body = `    IF 1 = 1.
      ev_result = ev_result + 1.
    ENDIF.`;
    const issues = await runSingle(wrap(body));
    expect(issues.length).to.equal(1);
  });

  it("cleared inside method, table appended, no issue", async () => {
    const def = `TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS foo EXPORTING et_tab TYPE ty_tab.`;
    const body = `    CLEAR et_tab.
    APPEND 1 TO et_tab.`;
    const issues = await runSingle(wrap(body, def));
    expect(issues.length).to.equal(0);
  });

  it("read via WRITE before assigned, issue", async () => {
    const issues = await runSingle(wrap("    WRITE ev_result.\n    ev_result = 1."));
    expect(issues.length).to.equal(1);
  });

  it("assigned on some paths only, no issue by default", async () => {
    const issues = await runSingle(wrap("    IF sy-index = 1.\n      ev_result = 5.\n    ENDIF."));
    expect(issues.length).to.equal(0);
  });

});

describe("Rule: clear_exporting_parameters, allPaths", () => {
  const config = new ClearExportingParametersConf();
  config.allPaths = true;

  const definition = `TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    TYPES: BEGIN OF ty_row, a TYPE i, b TYPE i, END OF ty_row.
    METHODS get RETURNING VALUE(rv_val) TYPE i RAISING cx_static_check.
    METHODS read EXPORTING ev_val TYPE i RAISING cx_static_check.
    METHODS foo
      IMPORTING iv_in TYPE i
      EXPORTING ev_result TYPE i et_tab TYPE ty_tab es_row TYPE ty_row eo_ref TYPE REF TO zcl_foo
      RAISING cx_static_check.`;

  const others = `  METHOD get.
    rv_val = 1.
  ENDMETHOD.
  METHOD read.
    ev_val = 1.
  ENDMETHOD.
ENDCLASS.`;

  const root = `CLASS cx_root DEFINITION PUBLIC ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

  const cx = `CLASS cx_static_check DEFINITION PUBLIC INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.`;

  /** the text of the statements with an issue */
  async function run(body: string): Promise<string[]> {
    const abap = wrap(body, definition).replace(/ENDCLASS\.$/, others);
    const reg = new Registry().addFiles([
      new MemoryFile("cx_root.clas.abap", root),
      new MemoryFile("cx_static_check.clas.abap", cx),
      new MemoryFile("zcl_foo.clas.abap", abap),
    ]);
    await reg.parseAsync();
    const obj = reg.getObject("CLAS", "ZCL_FOO")!;
    expect(new SyntaxLogic(reg, obj as ABAPObject).run().issues.map(i => i.getMessage())).to.deep.equal([]);
    const rule = new ClearExportingParameters();
    rule.setConfig(config);
    const rows = abap.split("\n");
    return rule.initialize(reg).run(obj).map(i => rows[i.getStart().getRow() - 1].trim());
  }

  const tests: {title: string, body: string, expected: string[]}[] = [
    {title: "IF without ELSE", expected: ["ENDMETHOD."],
      body: "IF iv_in = 1. ev_result = 5. ENDIF."},
    {title: "IF, ELSEIF without ELSE", expected: ["ENDMETHOD."],
      body: "IF iv_in = 1. ev_result = 5. ELSEIF iv_in = 2. ev_result = 6. ENDIF."},
    {title: "one branch does not assign", expected: ["ENDMETHOD."],
      body: "IF iv_in = 1. ev_result = 5. ELSEIF iv_in = 2. ELSE. ev_result = 6. ENDIF."},
    {title: "empty ELSE", expected: ["ENDMETHOD."],
      body: "IF iv_in = 1. ev_result = 5. ELSE. ENDIF."},
    {title: "all branches", expected: [],
      body: "IF iv_in = 1. ev_result = 5. ELSEIF iv_in = 2. CLEAR ev_result. ELSE. ev_result = 6. ENDIF."},
    {title: "cleared first", expected: [],
      body: "CLEAR ev_result. IF iv_in = 1. ev_result = 5. ENDIF."},
    {title: "assigned afterwards", expected: [],
      body: "IF iv_in = 1. ev_result = 5. ENDIF. ev_result = 6."},
    {title: "assigned by a call", expected: [],
      body: "me->read( IMPORTING ev_val = ev_result ). IF iv_in = 1. RETURN. ENDIF."},
    {title: "RETURN before the assignment", expected: ["RETURN."],
      body: "IF iv_in = 1.\nRETURN.\nENDIF. ev_result = 5."},
    {title: "RETURN after the assignment", expected: [],
      body: "IF iv_in = 1. ev_result = 1. RETURN. ENDIF. ev_result = 5."},
    {title: "CHECK outside of a loop", expected: ["CHECK iv_in = 1."],
      body: "CHECK iv_in = 1.\nev_result = 5."},
    {title: "EXIT outside of a loop", expected: ["EXIT."],
      body: "IF iv_in = 1.\nEXIT.\nENDIF. ev_result = 5."},
    {title: "one issue for each parameter", expected: ["RETURN."],
      body: "IF iv_in = 1.\nRETURN.\nENDIF. IF iv_in = 2. ev_result = 5. ENDIF."},
    {title: "two parameters", expected: ["RETURN.", "RETURN."],
      body: "IF iv_in = 1.\nRETURN.\nENDIF. ev_result = 5. CLEAR et_tab."},
    {title: "never assigned", expected: [],
      body: "IF iv_in = 1. RETURN. ENDIF."},
    {title: "RAISE instead of an assignment", expected: [],
      body: "IF iv_in = 1. RAISE EXCEPTION TYPE cx_static_check. ENDIF. ev_result = 5."},
    {title: "ASSERT that is always false", expected: [],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN OTHERS. ASSERT 1 = 2. ENDCASE."},
    {title: "ASSERT with a text that is always false", expected: [],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN OTHERS. ASSERT 1 = 'todo'. ENDCASE."},
    {title: "ASSERT that is always true", expected: ["ENDMETHOD."],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN OTHERS. ASSERT 1 = 1. ENDCASE."},
    {title: "ASSERT that can be true", expected: ["ENDMETHOD."],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN OTHERS. ASSERT iv_in = 2. ENDCASE."},
    {title: "error message", expected: [],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN 2. MESSAGE 'a' TYPE 'E'. WHEN OTHERS. MESSAGE e001(00). ENDCASE."},
    {title: "status message", expected: ["ENDMETHOD."],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN OTHERS. MESSAGE 'a' TYPE 'S' DISPLAY LIKE 'E'. ENDCASE."},
    {title: "CASE without WHEN OTHERS", expected: ["ENDMETHOD."],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN 2. ev_result = 6. ENDCASE."},
    {title: "CASE with WHEN OTHERS", expected: [],
      body: "CASE iv_in. WHEN 1. ev_result = 5. WHEN OTHERS. ev_result = 6. ENDCASE."},
    {title: "CASE TYPE OF without WHEN OTHERS", expected: ["ENDMETHOD."],
      body: "DATA lo TYPE REF TO object. CASE TYPE OF lo. WHEN TYPE zcl_foo INTO eo_ref. ENDCASE."},
    {title: "CASE TYPE OF with WHEN OTHERS", expected: [],
      body: "DATA lo TYPE REF TO object. CASE TYPE OF lo. WHEN TYPE zcl_foo INTO eo_ref. WHEN OTHERS. CLEAR eo_ref. ENDCASE."},
    {title: "only in a loop", expected: ["ENDMETHOD."],
      body: "DATA lt TYPE ty_tab. LOOP AT lt INTO DATA(ls). APPEND ls TO et_tab. ENDLOOP."},
    {title: "in a loop, cleared before it", expected: [],
      body: "DATA lt TYPE ty_tab. CLEAR et_tab. LOOP AT lt INTO DATA(ls). APPEND ls TO et_tab. ENDLOOP."},
    {title: "RETURN in a loop", expected: ["RETURN."],
      body: "DATA lt TYPE ty_tab. LOOP AT lt INTO DATA(ls).\nRETURN.\nENDLOOP. ev_result = 1."},
    {title: "EXIT, CHECK and CONTINUE in a loop", expected: [],
      body: "WHILE iv_in = 1. CHECK iv_in = 2. IF iv_in = 3. EXIT. ENDIF. CONTINUE. ENDWHILE. ev_result = 1."},
    {title: "endless DO, assigned before EXIT", expected: [],
      body: "DO. IF iv_in = sy-index. ev_result = 1. EXIT. ENDIF. ENDDO."},
    {title: "endless DO, EXIT without assignment", expected: ["ENDMETHOD."],
      body: "DO. IF iv_in = 1. EXIT. ENDIF. ev_result = 1. ENDDO."},
    {title: "DO 1 TIMES", expected: [],
      body: "DO 1 TIMES. ev_result = 1. ENDDO."},
    {title: "DO 1 TIMES with CHECK", expected: ["ENDMETHOD."],
      body: "DO 1 TIMES. CHECK iv_in = 1. ev_result = 1. ENDDO."},
    {title: "DO n TIMES", expected: ["ENDMETHOD."],
      body: "DO iv_in TIMES. ev_result = 1. ENDDO."},
    {title: "exception before the assignment", expected: ["ENDMETHOD."],
      body: "TRY. ev_result = get( ). CATCH cx_static_check. ENDTRY."},
    {title: "assigned in TRY and CATCH", expected: [],
      body: "TRY. ev_result = get( ). CATCH cx_static_check. CLEAR ev_result. ENDTRY."},
    {title: "cleared at the start of TRY", expected: [],
      body: "TRY. CLEAR ev_result. ev_result = get( ). CATCH cx_static_check. ENDTRY."},
    {title: "RETURN in CATCH", expected: ["RETURN."],
      body: "TRY. DATA(lv) = get( ). CATCH cx_static_check.\nRETURN.\nENDTRY. ev_result = lv."},
    {title: "exception raised again in CATCH", expected: [],
      body: "TRY. ev_result = get( ). CATCH cx_static_check INTO DATA(lx). RAISE EXCEPTION lx. ENDTRY."},
    {title: "exception in a nested TRY", expected: ["ENDMETHOD."],
      body: "TRY. TRY. get( ). CLEANUP. CLEAR ev_result. ENDTRY. ev_result = 1. CATCH cx_static_check. ENDTRY."},
    {title: "IS SUPPLIED", expected: [],
      body: "IF ev_result IS SUPPLIED. ev_result = 1. ENDIF."},
    {title: "IS SUPPLIED and another condition", expected: ["ENDMETHOD."],
      body: "IF ev_result IS SUPPLIED AND iv_in = 1. ev_result = 1. ENDIF."},
    {title: "IS SUPPLIED of another parameter", expected: ["ENDMETHOD."],
      body: "IF et_tab IS SUPPLIED. ev_result = 1. ENDIF."},
    {title: "IS NOT SUPPLIED with RETURN", expected: [],
      body: "IF ev_result IS NOT SUPPLIED. RETURN. ENDIF. ev_result = 1."},
    {title: "NOT ... IS SUPPLIED with RETURN", expected: [],
      body: "IF NOT ev_result IS SUPPLIED. RETURN. ENDIF. ev_result = 1."},
    {title: "CHECK IS SUPPLIED", expected: [],
      body: "CHECK ev_result IS SUPPLIED. ev_result = 1."},
    {title: "a component is assigned", expected: [],
      body: "es_row-a = 1."},
    {title: "a component is assigned on some paths", expected: ["ENDMETHOD."],
      body: "IF iv_in = 1. es_row-a = 1. ENDIF."},
    {title: "field symbol", expected: [],
      body: "ASSIGN ev_result TO FIELD-SYMBOL(<lv>). <lv> = 1."},
    {title: "read before it is assigned, only one issue", expected: ["ev_result = ev_result + 1."],
      body: "IF iv_in = 1.\nev_result = ev_result + 1.\nENDIF."},
    {title: "exporting parameter of the called method", expected: [],
      body: "IF iv_in = 1. me->foo( EXPORTING iv_in = 1 IMPORTING ev_result = DATA(lv) ). ENDIF."},
  ];

  for (const test of tests) {
    it(test.title, async () => {
      expect(await run(test.body)).to.deep.equal(test.expected);
    });
  }

  it("pass by value, no issue", async () => {
    const issues = await runSingle(wrap("    IF sy-index = 1.\n      ev_result = 5.\n    ENDIF.",
                                        "METHODS foo EXPORTING VALUE(ev_result) TYPE i."), config);
    expect(issues.length).to.equal(0);
  });

  it("skipNames, no issue", async () => {
    const skip = new ClearExportingParametersConf();
    skip.allPaths = true;
    skip.skipNames = ["ev_result"];
    const issues = await runSingle(wrap("    IF sy-index = 1.\n      ev_result = 5.\n    ENDIF."), skip);
    expect(issues.length).to.equal(0);
  });

  it("function module, issue", async () => {
    const issues = await runFiles(wrapFunctionModule("  IF sy-index = 1.\n    ev_result = 5.\n  ENDIF."), config);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(
      `EXPORTING parameter "ev_result" is not cleared or assigned on every path to this statement`);
    expect(issues[0].getStart().getRow()).to.equal(5);
  });

  it("function module, no issue", async () => {
    const issues = await runFiles(wrapFunctionModule("  CLEAR ev_result.\n  IF sy-index = 1.\n    ev_result = 5.\n  ENDIF."), config);
    expect(issues.length).to.equal(0);
  });

});
