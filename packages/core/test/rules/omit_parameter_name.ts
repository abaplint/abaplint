import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {expect} from "chai";
import {OmitParameterName} from "../../src/rules";
import {Issue} from "../../src/issue";
import {testRuleFixSingle} from "./_utils";

async function findIssues(abap: string, filename: string): Promise<readonly Issue[]> {
  const reg = new Registry().addFile(new MemoryFile(filename, abap));
  await reg.parseAsync();
  const rule = new OmitParameterName();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

function testFix(input: string, expected: string) {
  testRuleFixSingle(input, expected, new OmitParameterName());
}

describe("Rule: omit_parameter_name", () => {
  it("parser error", async () => {
    const abap = "parser error";
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("simple, one parameter", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  lcl_bar=>bar( imp = 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("simple, one parameter, local data same name as parameter", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA imp TYPE i.
  lcl_bar=>bar( imp ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("fixed", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  lcl_bar=>bar( 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("simple, two OPTIONAL parameters", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING
      imp TYPE i OPTIONAL
      imp2 TYPE i OPTIONAL.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  lcl_bar=>bar( imp = 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("Two parameters supplied", async () => {
    const abap = `
INTERFACE zif_abaplint_code_inspector.
  METHODS run
    IMPORTING
      iv_variant TYPE sci_chkv
      iv_save    TYPE abap_bool DEFAULT abap_false.
endinterface.

FORM bar.
  DATA li_code_inspector TYPE REF TO zif_abaplint_code_inspector.
  li_code_inspector->run(
    iv_variant = |{ p_chkv }|
    iv_save    = abap_true ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("preferred parameter", async () => {
    const abap = `
INTERFACE zif_abaplint_code_inspector.
  METHODS run
    IMPORTING
      in1 TYPE string optional
      in2 type string optional
      PREFERRED PARAMETER in1.
endinterface.

FORM bar.
  DATA li_code_inspector TYPE REF TO zif_abaplint_code_inspector.
  li_code_inspector->run( in1 = |sdf| ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("preferred parameter, escaped", async () => {
    const abap = `
INTERFACE zif_abaplint_code_inspector.
  METHODS run
    IMPORTING
      in1 TYPE string optional
      in2 type string optional
      PREFERRED PARAMETER !in1.
endinterface.

FORM bar.
  DATA li_code_inspector TYPE REF TO zif_abaplint_code_inspector.
  li_code_inspector->run( in1 = |sdf| ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("built-in method", async () => {
    const abap = `
DATA foo TYPE string.
foo = 'hello'.
foo = to_upper( val = foo ).`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("NEW, one parameter", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( imp = 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("NEW, parameter name already omitted", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("NEW #, one parameter", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW #( imp = 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("NEW, constructor inherited from super class", async () => {
    const abap = `
CLASS lcl_sup DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_bar DEFINITION INHERITING FROM lcl_sup.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( imp = 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("NEW, two OPTIONAL parameters", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING
      imp TYPE i OPTIONAL
      imp2 TYPE i OPTIONAL.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( imp = 2 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("NEW, two parameters supplied", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING
      imp TYPE i
      imp2 TYPE i OPTIONAL.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( imp = 2 imp2 = 3 ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("NEW, preferred parameter", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING
      in1 TYPE string OPTIONAL
      in2 TYPE string OPTIONAL
      PREFERRED PARAMETER in1.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( in2 = |sdf| ).
  ref = NEW lcl_bar( in1 = |sdf| ).
ENDFORM.`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("NEW, data reference to structure, not a constructor", async () => {
    const abap = `
TYPES: BEGIN OF ty_foo,
         imp TYPE i,
       END OF ty_foo.
DATA ref TYPE REF TO ty_foo.
ref = NEW ty_foo( imp = 2 ).`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

});

describe("Rule: omit_parameter_name, quick fixes", () => {

  it("quick fix 1", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  lcl_bar=>bar( imp = 2 ).
ENDFORM.`;
    const expected = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  lcl_bar=>bar( 2 ).
ENDFORM.`;
    testFix(abap, expected);
  });

  it("quick fix, NEW", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( imp = 2 ).
ENDFORM.`;
    const expected = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING imp TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ref TYPE REF TO lcl_bar.
  ref = NEW lcl_bar( 2 ).
ENDFORM.`;
    testFix(abap, expected);
  });

});