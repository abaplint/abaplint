import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES: BEGIN OF ENUM sn STRUCTURE es, x1, x2, END OF ENUM sn STRUCTURE es.
TYPES ty_base TYPE c LENGTH 2.
TYPES: BEGIN OF ENUM bn BASE TYPE ty_base, b1 VALUE IS INITIAL, b2 VALUE 'A', END OF ENUM bn.
TYPES al TYPE en.
TYPES: BEGIN OF ty_row, f TYPE en, END OF ty_row.
CONSTANTS ci TYPE i VALUE 1.
CONSTANTS: BEGIN OF cst, e TYPE en VALUE e2, i TYPE i VALUE 2, END OF cst.
DATA et TYPE STANDARD TABLE OF en WITH DEFAULT KEY.
DATA row TYPE ty_row.
DATA v TYPE en.
DATA w TYPE sn.
DATA ref TYPE REF TO en.
FIELD-SYMBOLS <f> TYPE en.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ENUM cn, c1, c2, END OF ENUM cn.
    TYPES: BEGIN OF ENUM tn STRUCTURE cs, y1, y2, END OF ENUM tn STRUCTURE cs.
    CONSTANTS k1 TYPE cn VALUE c2.
    CONSTANTS k2 TYPE cn VALUE lcl=>c2.
    CONSTANTS k3 TYPE tn VALUE cs-y2.
    CLASS-DATA k4 TYPE cn VALUE c1.
    DATA k5 TYPE string VALUE lcl=>cs-y1.
    CLASS-METHODS exp EXPORTING p TYPE en.
    CLASS-METHODS cha CHANGING p TYPE en.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD exp.
  ENDMETHOD.
  METHOD cha.
  ENDMETHOD.
ENDCLASS.
INTERFACE lif.
  TYPES: BEGIN OF ENUM fn, f1, f2, END OF ENUM fn.
  CONSTANTS k1 TYPE fn VALUE f1.
  CONSTANTS k2 TYPE fn VALUE lif=>f1.
ENDINTERFACE.
DATA vc TYPE lcl=>cn.

START-OF-SELECTION.
`;

function run(abap: string): string[] {
  return runProgram(declarations + abap).map(i => i.getMessage());
}

describe("syntax.ts, enumerated constants are constants", () => {

  const valid = [
    `DATA a TYPE en VALUE e2.`,
    `DATA a TYPE en VALUE E2.`,
    `CONSTANTS a TYPE en VALUE e2.`,
    `STATICS a TYPE en VALUE e2.`,
    `DATA a TYPE sn VALUE es-x2.`,
    `CONSTANTS a TYPE sn VALUE es-x2.`,
    `DATA a TYPE bn VALUE b1.`,
    `DATA a TYPE string VALUE e1.`,
    `CONSTANTS a TYPE string VALUE es-x2.`,
    `DATA a TYPE c LENGTH 10 VALUE e1.`,
    `DATA a TYPE c VALUE e2.`,
    `DATA a TYPE ty_base VALUE b1.`,
    `DATA a TYPE en VALUE IS INITIAL.`,
    `CONSTANTS a TYPE en VALUE IS INITIAL.`,
    `DATA a TYPE al VALUE e1.`,
    `DATA a LIKE e1 VALUE e2.`,
    `DATA a LIKE v VALUE e2.`,
    `DATA a LIKE LINE OF et VALUE e1.`,
    `DATA a LIKE row-f VALUE e1.`,
    `DATA a TYPE ty_row-f VALUE e1.`,
    `DATA a LIKE es VALUE es.`,
    `CONSTANTS b LIKE e1 VALUE e2.\nDATA a TYPE en VALUE b.\nDATA c TYPE string VALUE b.`,
    `DATA a TYPE en VALUE cst-e.`,
    `DATA a TYPE i VALUE cst-i.`,
    `DATA a TYPE string VALUE cst-e.`,
    `DATA a TYPE lcl=>cn VALUE lcl=>c2.`,
    `DATA a TYPE lcl=>cn VALUE lcl=>k1.`,
    `DATA a TYPE lcl=>tn VALUE lcl=>cs-y2.`,
    `DATA a TYPE lif=>fn VALUE lif=>f2.`,
    `DATA a TYPE string VALUE lcl=>c2.`,
    `DATA: BEGIN OF a, b TYPE en VALUE e2, c TYPE sn VALUE es-x2, END OF a.`,
    `CONSTANTS: BEGIN OF a, b TYPE en VALUE e2, c TYPE string VALUE e2, END OF a.`,
    `DATA a TYPE c LENGTH e2.`,
    `DATA a(e2) TYPE c.`,
    `DATA(r) = SWITCH i( v WHEN e1 THEN 1 WHEN e2 THEN 2 ).`,
    `DATA(r) = SWITCH i( w WHEN es-x1 THEN 1 ).`,
    `DATA(r) = SWITCH i( vc WHEN lcl=>c1 THEN 1 ).`,
    `ASSIGN e1 TO <f>.`,
    `GET REFERENCE OF e1 INTO ref.`,
    `ref = REF #( e1 ).`,
    `lcl=>cha( CHANGING p = v ).`,
  ];

  for (const abap of valid) {
    it("ok: " + abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const invalid: {abap: string, message: RegExp}[] = [
    ...["i", "int8", "n LENGTH 10", "x LENGTH 10", "xstring", "d", "t", "p", "f", "decfloat34", "utclong", "ty_row"].map(type => {
      return {abap: `DATA a TYPE ${type} VALUE e1.`, message: /enumerated constant e1 is only compatible/};
    }),
    {abap: `CONSTANTS a TYPE i VALUE e1.`, message: /enumerated constant e1 is only compatible/},
    {abap: `DATA a TYPE i VALUE es-x2.`, message: /enumerated constant es-x2 is only compatible/},
    {abap: `DATA a TYPE i VALUE cst-e.`, message: /enumerated constant cst-e is only compatible/},
    {abap: `DATA a TYPE i VALUE lcl=>c2.`, message: /enumerated constant lcl=>c2 is only compatible/},
    {abap: `DATA: BEGIN OF a, b TYPE i VALUE e2, END OF a.`, message: /enumerated constant e2 is only compatible/},
    ...["1", "0", "'A'", "'a' & 'b'", "es-x1", "es", "ci", "cst-i", "space", "abap_true", "lcl=>c1"].map(value => {
      return {abap: `DATA a TYPE en VALUE ${value}.`, message: /is not a constant of the enumerated type en/};
    }),
    {abap: `CONSTANTS a TYPE en VALUE 1.`, message: /is not a constant of the enumerated type en/},
    {abap: `DATA a TYPE bn VALUE 'A'.`, message: /is not a constant of the enumerated type bn/},
    {abap: `DATA a TYPE sn VALUE es.`, message: /is not a constant of the enumerated type sn/},
    {abap: `DATA a TYPE sn VALUE e1.`, message: /is not a constant of the enumerated type sn/},
    {abap: `DATA a TYPE lcl=>cn VALUE lcl=>cs-y2.`, message: /is not a constant of the enumerated type/},
    {abap: `DATA a TYPE en VALUE v.`, message: /VALUE, v is not a constant/},
    {abap: `DATA a TYPE en VALUE x1.`, message: /"x1" not found/},
    {abap: `DATA(r) = SWITCH i( v WHEN w THEN 1 ).`, message: /must be a literal or a constant/},
    {abap: `e1 = v.`, message: /"e1" cannot be modified/},
    {abap: `CLEAR e1.`, message: /"e1" cannot be modified/},
    {abap: `es-x1 = es-x2.`, message: /"es" cannot be modified/},
    {abap: `CLEAR es.`, message: /"es" cannot be modified/},
    {abap: `lcl=>c1 = lcl=>c2.`, message: /"c1" cannot be modified/},
    {abap: `CLEAR lcl=>cs-y1.`, message: /"cs" cannot be modified/},
    {abap: `READ TABLE et INDEX 1 INTO e1.`, message: /"e1" cannot be modified/},
    {abap: `LOOP AT et INTO e1.\nENDLOOP.`, message: /"e1" cannot be modified/},
    {abap: `lcl=>exp( IMPORTING p = e1 ).`, message: /"e1" cannot be modified/},
    {abap: `lcl=>cha( CHANGING p = e1 ).`, message: /"e1" cannot be modified/},
  ];

  for (const {abap, message} of invalid) {
    it("error: " + abap.replace(/\n/g, " "), () => {
      const issues = run(abap);
      expect(issues.length).to.equal(1, issues.join(", "));
      expect(issues[0]).to.match(message);
    });
  }

});
