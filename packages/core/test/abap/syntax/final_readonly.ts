import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, FINAL( ) declarations are read-only", () => {
  const pre = `
TYPES: BEGIN OF ty, comp TYPE i, END OF ty.
TYPES tt TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    METHODS chg CHANGING c TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD chg.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lt TYPE tt.
  DATA ls TYPE ty.
  DATA lo TYPE REF TO lcl.
  DATA ld TYPE REF TO i.
`;

  const errors: {name: string, abap: string, variable: string}[] = [
    {name: "assignment", abap: `FINAL(x) = 1.
x = 2.`, variable: "x"},
    {name: "calculation assignment", abap: `FINAL(x) = 1.
x += 2.`, variable: "x"},
    {name: "CLEAR", abap: `FINAL(x) = 1.
CLEAR x.`, variable: "x"},
    {name: "structure component", abap: `FINAL(s) = ls.
s-comp = 2.`, variable: "s"},
    {name: "APPEND", abap: `FINAL(t) = lt.
APPEND ls TO t.`, variable: "t"},
    {name: "INSERT", abap: `FINAL(t) = lt.
INSERT ls INTO TABLE t.`, variable: "t"},
    {name: "SORT", abap: `FINAL(t) = lt.
SORT t.`, variable: "t"},
    {name: "LOOP INTO", abap: `FINAL(x) = ls.
LOOP AT lt INTO x.
ENDLOOP.`, variable: "x"},
    {name: "CHANGING parameter", abap: `FINAL(x) = 1.
lo->chg( CHANGING c = x ).`, variable: "x"},
    {name: "table expression", abap: `FINAL(t) = lt.
t[ 1 ]-comp = 3.`, variable: "t"},
    {name: "LOOP INTO FINAL( ), changed in the loop", abap: `LOOP AT lt INTO FINAL(row).
  row-comp = 1.
ENDLOOP.`, variable: "row"},
  ];

  for (const test of errors) {
    it("error, " + test.name, () => {
      const issues = runProgram(pre + test.abap);
      expect(issues[0]?.getMessage()).to.equal(`"${test.variable}" cannot be modified, it is readonly`);
    });
  }

  const ok: {name: string, abap: string}[] = [
    {name: "read", abap: `FINAL(x) = 1.
DATA y TYPE i.
y = x + 1.
WRITE x.`},
    {name: "LOOP INTO FINAL( )", abap: `LOOP AT lt INTO FINAL(row).
  WRITE row-comp.
ENDLOOP.`},
    {name: "attribute of the referenced object", abap: `lo = NEW #( ).
FINAL(o) = lo.
o->attr = 2.`},
    {name: "dereferenced data", abap: `ld = NEW #( ).
FINAL(d) = ld.
d->* = 2.`},
    {name: "DATA( ) can be changed", abap: `DATA(x) = 1.
x = 2.`},
    {name: "system field", abap: `sy-subrc = 4.`},
  ];

  for (const test of ok) {
    it("ok, " + test.name, () => {
      const issues = runProgram(pre + test.abap);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  it("error, CLEAR constant", () => {
    const issues = runProgram(`CONSTANTS c TYPE i VALUE 1.
CLEAR c.`);
    expect(issues[0]?.getMessage()).to.equal(`"c" cannot be modified, it is readonly`);
  });

  it("error, CLEAR importing parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CLEAR iv.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"iv" cannot be modified, it is readonly`);
  });

  it("ok, CLEAR importing parameter passed by value", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING VALUE(iv) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CLEAR iv.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, importing parameter passed to CALL FUNCTION TABLES", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS foo IMPORTING it_values TYPE ty_tab iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CALL FUNCTION 'RS_CREATE_VARIANT_255'
      TABLES
        vari_contents = it_values
      EXCEPTIONS
        OTHERS        = 1.
  ENDMETHOD.
ENDCLASS.
FORM bar CHANGING cv TYPE i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, FINAL( ) variable passed to CALL FUNCTION TABLES", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS foo IMPORTING it_values TYPE ty_tab iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    FINAL(lt_copy) = it_values.
    CALL FUNCTION 'Z_FOO'
      TABLES
        tab = lt_copy.
  ENDMETHOD.
ENDCLASS.
FORM bar CHANGING cv TYPE i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, importing parameter passed to CALL FUNCTION IMPORTING", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS foo IMPORTING it_values TYPE ty_tab iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CALL FUNCTION 'Z_FOO'
      IMPORTING
        ev = iv.
  ENDMETHOD.
ENDCLASS.
FORM bar CHANGING cv TYPE i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, importing parameter passed to CALL FUNCTION CHANGING", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS foo IMPORTING it_values TYPE ty_tab iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CALL FUNCTION 'Z_FOO'
      CHANGING
        cv = iv.
  ENDMETHOD.
ENDCLASS.
FORM bar CHANGING cv TYPE i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"iv" cannot be modified, it is readonly`);
  });

  it("ok, importing parameter passed to PERFORM CHANGING", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS foo IMPORTING it_values TYPE ty_tab iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    PERFORM bar CHANGING iv.
  ENDMETHOD.
ENDCLASS.
FORM bar CHANGING cv TYPE i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});
