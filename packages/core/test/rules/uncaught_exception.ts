import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {expect} from "chai";
import {UncaughtException} from "../../src/rules";
import {Issue} from "../../src/issue";

const cx_root = `CLASS cx_root DEFINITION PUBLIC.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

const cx_static_check = `CLASS cx_static_check DEFINITION PUBLIC INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.`;

const cx_salv_not_found = `CLASS cx_salv_not_found DEFINITION PUBLIC INHERITING FROM cx_salv_error.
ENDCLASS.
CLASS cx_salv_not_found IMPLEMENTATION.
ENDCLASS.` ;

const cx_salv_error = `CLASS cx_salv_error DEFINITION PUBLIC INHERITING FROM cx_static_check.
ENDCLASS.
CLASS cx_salv_error IMPLEMENTATION.
ENDCLASS.`;

const ycx_object_not_processed = `class YCX_OBJECT_NOT_PROCESSED definition
  public
  inheriting from CX_STATIC_CHECK
  create public .
ENDCLASS.

CLASS YCX_OBJECT_NOT_PROCESSED IMPLEMENTATION.
ENDCLASS.`;

const cx_no_check = `CLASS cx_no_check DEFINITION INHERITING FROM cx_root PUBLIC.
ENDCLASS.
CLASS cx_no_check IMPLEMENTATION.
ENDCLASS.`;

async function findIssues(abap: string, filename: string, extra: MemoryFile[] = []): Promise<readonly Issue[]> {
  const reg = new Registry().addFile(new MemoryFile(filename, abap));
  reg.addFile(new MemoryFile("cx_root.clas.abap", cx_root));
  reg.addFile(new MemoryFile("cx_no_check.clas.abap", cx_no_check));
  reg.addFile(new MemoryFile("cx_static_check.clas.abap", cx_static_check));
  reg.addFile(new MemoryFile("cx_salv_error.clas.abap", cx_salv_error));
  reg.addFile(new MemoryFile("cx_salv_not_found.clas.abap", cx_salv_not_found));
  reg.addFile(new MemoryFile("ycx_object_not_processed.clas.abap", ycx_object_not_processed));
  reg.addFiles(extra);
  await reg.parseAsync();
  const rule = new UncaughtException().initialize(reg);
  const issues: Issue[] = [];
  for (const o of reg.getObjects()) {
    issues.push(...rule.run(o));
  }
  return issues;
}

describe("Rule: uncaught_exception", () => {

  it("PROG parser error, no issues expected", async () => {
    const abap = "parser error";
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("PROG no issue", async () => {
    const abap = "WRITE 2.";
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("PROG, no error at top level", async () => {
    const abap = `
  CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  ENDCLASS.
  CLASS lcx_error IMPLEMENTATION.
  ENDCLASS.
  RAISE EXCEPTION TYPE lcx_error.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("PROG, error for FORM", async () => {
    const abap = `
    CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
    ENDCLASS.
    CLASS lcx_error IMPLEMENTATION.
    ENDCLASS.

    FORM bar.
      RAISE EXCEPTION TYPE lcx_error.
    ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("PROG, FORM fixed", async () => {
    const abap = `
    CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
    ENDCLASS.
    CLASS lcx_error IMPLEMENTATION.
    ENDCLASS.

    FORM bar RAISING lcx_error.
      RAISE EXCEPTION TYPE lcx_error.
    ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("Method with raise", async () => {
    const abap = `
  CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  ENDCLASS.
  CLASS lcx_error IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl_class DEFINITION.
    PUBLIC SECTION.
      METHODS foobar.
  ENDCLASS.
  CLASS lcl_class IMPLEMENTATION.
    METHOD foobar.
      RAISE EXCEPTION TYPE lcx_error.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("Method with raise, fixed, propagate", async () => {
    const abap = `
  CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  ENDCLASS.
  CLASS lcx_error IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl_class DEFINITION.
    PUBLIC SECTION.
      METHODS foobar RAISING lcx_error.
  ENDCLASS.
  CLASS lcl_class IMPLEMENTATION.
    METHOD foobar.
      RAISE EXCEPTION TYPE lcx_error.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("TRY without CATCH, no effect", async () => {
    const abap = `
    CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
    ENDCLASS.
    CLASS lcx_error IMPLEMENTATION.
    ENDCLASS.

    FORM bar.
      TRY.
        RAISE EXCEPTION TYPE lcx_error.
      ENDTRY.
    ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("fixed via TRY CATCH", async () => {
    const abap = `
    CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
    ENDCLASS.
    CLASS lcx_error IMPLEMENTATION.
    ENDCLASS.

    FORM bar.
      TRY.
        RAISE EXCEPTION TYPE lcx_error.
      CATCH lcx_error.
        RETURN.
      ENDTRY.
    ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("error derived method call, in method 'moo'", async () => {
    const abap = `
  CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  ENDCLASS.
  CLASS lcx_error IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl_class DEFINITION.
    PUBLIC SECTION.
      METHODS moo.
      METHODS foobar RAISING lcx_error.
  ENDCLASS.
  CLASS lcl_class IMPLEMENTATION.
    METHOD moo.
      foobar( ).
    ENDMETHOD.
    METHOD foobar.
      RAISE EXCEPTION TYPE lcx_error.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it.skip("no error, super classed, local exceptions", async () => {
    const abap = `
  CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  ENDCLASS.
  CLASS lcx_error IMPLEMENTATION.
  ENDCLASS.

  CLASS lcx_sub DEFINITION INHERITING FROM lcx_error.
  ENDCLASS.
  CLASS lcx_sub IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl_class DEFINITION.
    PUBLIC SECTION.
      METHODS foobar RAISING lcx_error.
  ENDCLASS.
  CLASS lcl_class IMPLEMENTATION.
    METHOD foobar.
      RAISE EXCEPTION TYPE lcx_sub.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("caught via super", async () => {
    const abap = `
REPORT zfoobar.
CLASS lcl_alv DEFINITION.
  PUBLIC SECTION.
    METHODS set_text
      RAISING
        cx_salv_not_found.
    METHODS show_alv.
ENDCLASS.

CLASS lcl_alv IMPLEMENTATION.

  METHOD set_text.
    RETURN.
  ENDMETHOD.

  METHOD show_alv.
    DATA: lx_error TYPE REF TO cx_root.

    TRY.
        set_text( ).
      CATCH cx_root INTO lx_error.
* cx_root is a parent of cx_salv_not_found
    ENDTRY.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("Method with raise, expect error", async () => {
    const abap = `
    CLASS lcl_file DEFINITION.
    PUBLIC SECTION.
      CLASS-METHODS download.
  ENDCLASS.

  CLASS lcl_file IMPLEMENTATION.
    METHOD download.
      RAISE EXCEPTION TYPE ycx_object_not_processed.
    ENDMETHOD.
  ENDCLASS.`;
    const file = new MemoryFile("zreport.prog.abap", `INCLUDE zinclude.`);
    const issues = await findIssues(abap, "zinclude.prog.abap", [file]);
    expect(issues.length).to.equal(1);
  });

  it("Method with raise, fixed", async () => {
    const abap = `
  CLASS lcl_file DEFINITION.
    PUBLIC SECTION.
      CLASS-METHODS download RAISING ycx_object_not_processed cx_abap_invalid_value.
  ENDCLASS.

  CLASS lcl_file IMPLEMENTATION.
    METHOD download.
      RAISE EXCEPTION TYPE ycx_object_not_processed.
    ENDMETHOD.
  ENDCLASS.`;
    const file = new MemoryFile("zreport.prog.abap", `INCLUDE zinclude.`);
    const issues = await findIssues(abap, "zinclude.prog.abap", [file]);
    expect(issues.length).to.equal(0);
  });

  it("PROG with INCL, INCL should be skipped", async () => {
    const progabap = `
    REPORT ytop.
    INCLUDE ysub.`;
    const inclabap = `CLASS lcl_file DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS download RAISING cx_static_check.
ENDCLASS.
CLASS lcl_file IMPLEMENTATION.
  METHOD download.
    RAISE EXCEPTION TYPE cx_static_check.
  ENDMETHOD.
ENDCLASS.`;
    const inclxml = `<SUBC>I</SUBC>`;
    const sub1 = new MemoryFile("ysub.prog.abap", inclabap);
    const sub2 = new MemoryFile("ysub.prog.xml", inclxml);
    const issues = await findIssues(progabap, "ytop.prog.abap", [sub1, sub2]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  // todo, the INCLUDE should be expanded when traversing the structure
  it.skip("PROG with INCL, expect error", async () => {
    const progabap = `
    REPORT ytop.
    INCLUDE ysub.`;
    const inclabap = `CLASS lcl_file DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS download.
ENDCLASS.
CLASS lcl_file IMPLEMENTATION.
  METHOD download.
    RAISE EXCEPTION TYPE cx_static_check.
  ENDMETHOD.
ENDCLASS.`;
    const inclxml = `<SUBC>I</SUBC>`;
    const sub1 = new MemoryFile("ysub.prog.abap", inclabap);
    const sub2 = new MemoryFile("ysub.prog.xml", inclxml);
    const issues = await findIssues(progabap, "ytop.prog.abap", [sub1, sub2]);
    expect(issues.length).to.equal(1);
  });

  it("ignore cx_no_check", async () => {
    const progabap = `
CLASS lx DEFINITION INHERITING FROM cx_no_check.
ENDCLASS.
CLASS lx IMPLEMENTATION.
ENDCLASS.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    RAISE EXCEPTION TYPE lx.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "ytop.prog.abap");
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ignore cx_no_check, hierachy", async () => {
    const progabap = `
CLASS lx DEFINITION INHERITING FROM cx_no_check.
ENDCLASS.
CLASS lx IMPLEMENTATION.
ENDCLASS.

CLASS _ DEFINITION INHERITING FROM lx.
ENDCLASS.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    RAISE EXCEPTION TYPE _.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "ytop.prog.abap");
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ignore cx_no_check, hierachy", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TRY.
      CATCH cx_root.
        RAISE EXCEPTION TYPE cx_salv_error.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "ytop.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_SALV_ERROR");
  });

  it("raise exception new", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    RAISE EXCEPTION NEW cx_salv_error( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "newex.prog.abap");
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_SALV_ERROR");
  });

  it("raise exception variable, static type cx_root", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TRY.
        bar( ).
      CATCH cx_root INTO DATA(lx).
        RAISE EXCEPTION lx.
    ENDTRY.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_ROOT");
  });

  it("raise exception variable, static type cx_root, RAISING cx_root", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo RAISING cx_root.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TRY.
        bar( ).
      CATCH cx_root INTO DATA(lx).
        RAISE EXCEPTION lx.
    ENDTRY.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("raise exception variable, static type cx_root, outer CATCH cx_root", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TRY.
        TRY.
            bar( ).
          CATCH cx_root INTO DATA(lx).
            RAISE EXCEPTION lx.
        ENDTRY.
      CATCH cx_root.
    ENDTRY.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("raise exception variable, static type cx_static_check", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lx TYPE REF TO cx_static_check.
    RAISE EXCEPTION lx.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_STATIC_CHECK");
  });

  it("raise exception variable, static type cx_static_check, RAISING cx_static_check", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo RAISING cx_static_check.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lx TYPE REF TO cx_static_check.
    RAISE EXCEPTION lx.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("raise exception variable, static type inherits from cx_static_check", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TRY.
        bar( ).
      CATCH cx_salv_error INTO DATA(lx).
        RAISE EXCEPTION lx.
    ENDTRY.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_SALV_ERROR");
  });

  it("raise exception variable, static type cx_no_check", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lx TYPE REF TO cx_no_check.
    RAISE EXCEPTION lx.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("raise exception variable, static type cx_dynamic_check", async () => {
    const cx_dynamic_check = `CLASS cx_dynamic_check DEFINITION PUBLIC INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_dynamic_check IMPLEMENTATION.
ENDCLASS.`;
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lx TYPE REF TO cx_dynamic_check.
    RAISE EXCEPTION lx.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap", [new MemoryFile("cx_dynamic_check.clas.abap", cx_dynamic_check)]);
    expect(issues.length).to.equal(0);
  });

  it("raise exception variable in CLEANUP, same as RAISE EXCEPTION TYPE", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar RAISING cx_salv_error.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lx TYPE REF TO cx_root.
    TRY.
        RETURN.
      CLEANUP.
        RAISE EXCEPTION lx.
    ENDTRY.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "reraise.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_ROOT");
  });

  it("constructor exception, CREATE OBJECT", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor RAISING cx_static_check.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM foo.
  DATA lo TYPE REF TO lcl.
  CREATE OBJECT lo.
ENDFORM.`;
    const issues = await findIssues(progabap, "create_object.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception cx_static_check");
  });

  it("constructor exception, NEW inferred type", async () => {
    const progabap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor RAISING cx_static_check.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM foo.
  DATA lo TYPE REF TO lcl.
  lo = NEW #( ).
ENDFORM.`;
    const issues = await findIssues(progabap, "new_object.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception cx_static_check");
  });

  it("uncaught exception in second CATCH block (chained)", async () => {
    const progabap = `
CLASS lcx_error1 DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_error1 IMPLEMENTATION.
ENDCLASS.

CLASS lcx_error2 DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_error2 IMPLEMENTATION.
ENDCLASS.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TRY.
        RETURN.
      CATCH lcx_error1.
        RETURN.
      CATCH lcx_error2.
        RAISE EXCEPTION TYPE cx_salv_error.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(progabap, "chained.prog.abap");
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Uncaught exception CX_SALV_ERROR");
  });

  describe("INCLUDE programs", () => {

    const intf = `
INTERFACE lif.
  METHODS without_ex.
  METHODS with_ex RAISING cx_static_check.
ENDINTERFACE.`;

    const model = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~without_ex.
    RAISE EXCEPTION TYPE cx_static_check.
  ENDMETHOD.
  METHOD lif~with_ex.
    RAISE EXCEPTION TYPE cx_static_check.
  ENDMETHOD.
ENDCLASS.`;

    function include(name: string, abap: string): MemoryFile[] {
      return [
        new MemoryFile(name + ".prog.abap", abap),
        new MemoryFile(name + ".prog.xml", "<SUBC>I</SUBC>"),
      ];
    }

    it("local class in include, via nested includes", async () => {
      const issues = await findIssues("REPORT zmain.\nINCLUDE zapp.", "zmain.prog.abap", [
        ...include("zapp", "INCLUDE zintf.\nINCLUDE zmodel."),
        ...include("zintf", intf),
        ...include("zmodel", model),
      ]);
      expect(issues.length).to.equal(1);
      expect(issues[0].getFilename()).to.equal("zmodel.prog.abap");
      expect(issues[0].getStart().getRow()).to.equal(8);
    });

    it("include used by two programs, reported once", async () => {
      const issues = await findIssues("REPORT zmain1.\nINCLUDE zintf.\nINCLUDE zmodel.", "zmain1.prog.abap", [
        new MemoryFile("zmain2.prog.abap", "REPORT zmain2.\nINCLUDE zintf.\nINCLUDE zmodel."),
        ...include("zintf", intf),
        ...include("zmodel", model),
      ]);
      expect(issues.length).to.equal(1);
    });

    it("first program has syntax errors, the second is used", async () => {
      const issues = await findIssues("REPORT zmain1.\nINCLUDE zmodel.", "zmain1.prog.abap", [
        new MemoryFile("zmain2.prog.abap", "REPORT zmain2.\nINCLUDE zintf.\nINCLUDE zmodel."),
        ...include("zintf", intf),
        ...include("zmodel", model),
      ]);
      expect(issues.length).to.equal(1);
    });

    it("include not used anywhere, no issues", async () => {
      const issues = await findIssues("REPORT zmain.", "zmain.prog.abap", [
        ...include("zintf", intf),
        ...include("zmodel", model),
      ]);
      expect(issues.length).to.equal(0);
    });

    const exceptions = `
CLASS lcx_nocheck DEFINITION INHERITING FROM cx_no_check.
ENDCLASS.
CLASS lcx_nocheck IMPLEMENTATION.
ENDCLASS.
CLASS lcx_static DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_static IMPLEMENTATION.
ENDCLASS.`;

    const raising = `
FORM foo RAISING cx_static_check.
  RAISE EXCEPTION TYPE lcx_nocheck.
  RAISE EXCEPTION TYPE lcx_static.
ENDFORM.
FORM bar.
  RAISE EXCEPTION TYPE lcx_static.
ENDFORM.`;

    it("exception classes from another include", async () => {
      const issues = await findIssues("REPORT zmain.\nINCLUDE zexceptions.\nINCLUDE zforms.", "zmain.prog.abap", [
        ...include("zexceptions", exceptions),
        ...include("zforms", raising),
      ]);
      expect(issues.length).to.equal(1);
      expect(issues[0].getFilename()).to.equal("zforms.prog.abap");
      expect(issues[0].getStart().getRow()).to.equal(7);
    });

    it("exception classes from an include, raised in the main program", async () => {
      const issues = await findIssues("REPORT zmain.\nINCLUDE zexceptions." + raising, "zmain.prog.abap",
                                      include("zexceptions", exceptions));
      expect(issues.length).to.equal(1);
      expect(issues[0].getStart().getRow()).to.equal(8);
    });

  });

});
