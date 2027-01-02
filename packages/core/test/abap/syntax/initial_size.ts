import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

type Position = "interface" | "class" | "method" | "static" | "form";

const abap = (position: Position, code: string) => {
  const at = (p: Position) => p === position ? code : "";
  return `
INTERFACE lif.
  CONSTANTS ik TYPE i VALUE 2.
  ${at("interface")}
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    CONSTANTS k TYPE i VALUE 2.
    CONSTANTS: BEGIN OF sc,
                 f TYPE i VALUE 3,
               END OF sc.
    CLASS-DATA so TYPE REF TO lcl.
    CLASS-DATA stat TYPE i.
    METHODS run.
    CLASS-METHODS stm.
    ${at("class")}
  PRIVATE SECTION.
    CONSTANTS priv TYPE i VALUE 2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${at("method")}
  ENDMETHOD.
  METHOD stm.
    ${at("static")}
  ENDMETHOD.
ENDCLASS.
FORM foo.
  TYPES: BEGIN OF ty,
           a TYPE i,
           b TYPE i,
         END OF ty.
  CONSTANTS k5 TYPE i VALUE 5.
  CONSTANTS char TYPE c LENGTH 1 VALUE 'A'.
  CONSTANTS negative TYPE i VALUE -1.
  CONSTANTS: BEGIN OF cs,
               n TYPE i VALUE 5,
             END OF cs.
  DATA ref TYPE REF TO lcl.
  DATA dref TYPE REF TO ty.
  DATA void TYPE REF TO cl_void.
  DATA v TYPE i.
  FIELD-SYMBOLS <i> TYPE i.
  ${at("form")}
ENDFORM.`;
};

const run = (position: Position, code: string) => runProgram(abap(position, code)).map(i => i.getMessage());

describe("syntax.ts, INITIAL SIZE", () => {

  const table = "DATA x TYPE STANDARD TABLE OF i INITIAL SIZE";
  const valid: {[position in Position]: string[]} = {
    form: [
      `${table} k5.`,
      `${table} cs-n.`,
      `${table} lcl=>k.`,
      `${table} lcl=>sc-f.`,
      `${table} lif=>ik.`,
      `${table} ref->k.`,
      `${table} ref->sc-f.`,
      `${table} ref->lif~ik.`,
      `${table} ref->so->k.`,
      `${table} lcl=>so->k.`,
      `${table} cl_void=>k.`,
      `${table} void->k.`,
      `CONSTANTS initial TYPE i VALUE 1. ${table} initial.`,
      "DATA x TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line INITIAL SIZE cs-n.",
      "DATA x TYPE HASHED TABLE OF i INITIAL SIZE cs-n WITH UNIQUE KEY table_line.",
      "DATA x TYPE TABLE OF i INITIAL SIZE k5 WITH HEADER LINE.",
      "DATA x TYPE TABLE OF i WITH HEADER LINE INITIAL SIZE k5.",
      "DATA x TYPE TABLE OF REF TO lcl INITIAL SIZE k5.",
      "DATA x TYPE STANDARD TABLE OF i INITIAL SIZE k5 VALUE IS INITIAL.",
      "DATA x LIKE STANDARD TABLE OF k5 INITIAL SIZE k5.",
      "DATA x LIKE TABLE OF ref INITIAL SIZE ref->k.",
      "DATA x TYPE RANGE OF i INITIAL SIZE k5.",
      "DATA x LIKE RANGE OF v INITIAL SIZE ref->k.",
      "DATA: BEGIN OF x, t TYPE STANDARD TABLE OF i INITIAL SIZE k5, END OF x.",
      "STATICS x TYPE STANDARD TABLE OF i INITIAL SIZE k5.",
      "TYPES tt TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE k5.",
      "TYPES tt TYPE STANDARD TABLE OF i INITIAL SIZE ref->k WITH EMPTY KEY.",
      "TYPES tt TYPE SORTED TABLE OF ty WITH UNIQUE KEY a b INITIAL SIZE k5.",
      "TYPES tt TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY s COMPONENTS b INITIAL SIZE k5.",
      "TYPES tt TYPE RANGE OF i INITIAL SIZE k5.",
      "TYPES: BEGIN OF ts, t TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE k5, END OF ts.",
    ],
    interface: ["TYPES tt TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE ik."],
    class: [
      `${table} k.`,
      `${table} lcl=>k.`,
      `${table} sc-f.`,
      "CLASS-DATA x TYPE STANDARD TABLE OF i INITIAL SIZE so->k.",
      "CLASS-DATA x TYPE STANDARD TABLE OF i INITIAL SIZE lif=>ik READ-ONLY.",
    ],
    method: [`${table} me->k.`, `${table} priv.`, `${table} lif~ik.`],
    static: [`${table} so->k.`, `${table} k.`],
  };
  for (const position of Object.keys(valid) as Position[]) {
    for (const code of valid[position]) {
      it(`valid, ${position}: ${code}`, () => {
        expect(run(position, code)).to.deep.equal([]);
      });
    }
  }

  const notConstant = (name: string) => `VALUE, ${name} is not a constant`;
  const notNumeric = (name: string) => `INITIAL SIZE, ${name} is not an unsigned numeric constant`;
  const invalid: [Position, string, string][] = [
    ["form", `${table} v.`, notConstant("v")],
    ["form", `${table} <i>.`, notConstant("<i>")],
    ["form", `${table} sy-index.`, notConstant("sy-index")],
    ["form", `${table} lcl=>stat.`, notConstant("lcl=>stat")],
    ["form", `${table} ref->stat.`, notConstant("ref->stat")],
    ["form", `${table} dref->a.`, notConstant("dref->a")],
    ["form", `${table} nope.`, `"nope" not found, findTop`],
    ["form", `${table} lcl=>nope.`, `Attribute or constant "nope" not found in "lcl"`],
    ["form", `${table} ref->priv.`, `Attribute "priv" is private and cannot be accessed`],
    ["form", `${table} 'A'.`, notNumeric("'A'")],
    ["form", `${table} -5.`, notNumeric("-5")],
    ["form", `${table} +5.`, notNumeric("+5")],
    ["form", `${table} ' 5'.`, notNumeric("' 5'")],
    ["form", `${table} '1.5'.`, notNumeric("'1.5'")],
    ["form", `${table} '5'(001).`, notNumeric("'5'(001)")],
    ["form", `${table} char.`, notNumeric("char")],
    ["form", `${table} negative.`, notNumeric("negative")],
    ["form", `${table} cs.`, notNumeric("cs")],
    ["form", `${table} space.`, notNumeric("space")],
    ["form", "DATA x TYPE RANGE OF i INITIAL SIZE v.", notConstant("v")],
    ["form", "DATA x LIKE TABLE OF v INITIAL SIZE v.", notConstant("v")],
    ["form", "DATA: BEGIN OF x, t TYPE STANDARD TABLE OF i INITIAL SIZE v, END OF x.", notConstant("v")],
    ["form", "STATICS x TYPE STANDARD TABLE OF i INITIAL SIZE v.", notConstant("v")],
    ["form", "TYPES tt TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE v.", notConstant("v")],
    ["class", `${table} stat.`, notConstant("stat")],
    ["class", `${table} me->k.`, `"me" not found, findTop`],
    ["class", `${table} late. CONSTANTS late TYPE i VALUE 1.`, `"late" not found, findTop`],
    ["static", `${table} me->k.`, `"me" cannot be used in static methods`],
  ];
  for (const [position, code, message] of invalid) {
    it(`not valid, ${position}: ${code}`, () => {
      expect(run(position, code)).to.deep.equal([message]);
    });
  }
});
