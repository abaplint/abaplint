import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty_row,
         name  TYPE string,
         value TYPE string,
       END OF ty_row.
TYPES ty_default TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
TYPES ty_empty TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
TYPES ty_name TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY name.
TYPES ty_value TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY value.
TYPES ty_both TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY name value.
TYPES ty_open TYPE STANDARD TABLE OF ty_row.
TYPES: BEGIN OF ty_num,
         name  TYPE string,
         count TYPE i,
       END OF ty_num.
TYPES ty_num_default TYPE STANDARD TABLE OF ty_num WITH DEFAULT KEY.
TYPES ty_num_name TYPE STANDARD TABLE OF ty_num WITH NON-UNIQUE KEY name.
TYPES: BEGIN OF ty_nested,
         sub TYPE ty_row,
       END OF ty_nested.
TYPES ty_nested_default TYPE STANDARD TABLE OF ty_nested WITH DEFAULT KEY.
TYPES ty_nested_sub TYPE STANDARD TABLE OF ty_nested WITH NON-UNIQUE KEY sub.
TYPES ty_line_default TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
TYPES ty_line TYPE STANDARD TABLE OF string WITH NON-UNIQUE KEY table_line.
TYPES ty_void_default TYPE STANDARD TABLE OF something_void WITH DEFAULT KEY.
TYPES ty_void_name TYPE STANDARD TABLE OF something_void WITH NON-UNIQUE KEY name.
`;

const cases: {formal: string, actual: string, ok: boolean}[] = [
  {formal: "ty_name", actual: "ty_name", ok: true},
  {formal: "ty_name", actual: "ty_default", ok: false},
  {formal: "ty_name", actual: "ty_empty", ok: false},
  {formal: "ty_name", actual: "ty_value", ok: false},
  {formal: "ty_default", actual: "ty_name", ok: false},
  {formal: "ty_default", actual: "ty_both", ok: true},
  {formal: "ty_both", actual: "ty_default", ok: true},
  {formal: "ty_empty", actual: "ty_name", ok: false},
  {formal: "ty_open", actual: "ty_name", ok: true},
  {formal: "ty_num_default", actual: "ty_num_name", ok: true},
  {formal: "ty_line_default", actual: "ty_line", ok: true},
  // not decided
  {formal: "ty_nested_default", actual: "ty_nested_sub", ok: true},
  {formal: "ty_void_default", actual: "ty_void_name", ok: true},
];

const kinds: {[kind: string]: string} = {
  "CHANGING": "CHANGING",
  "IMPORTING": "EXPORTING",
  "EXPORTING": "IMPORTING",
};

describe("syntax, the primary key of a table parameter must have the same components", () => {
  for (const [kind, call] of Object.entries(kinds)) {
    for (const {formal, actual, ok} of cases) {
      it(`${ok ? "ok" : "error"}, ${kind}, ${actual} for ${formal}`, () => {
        const issues = runProgram(`${setup}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run ${kind} p TYPE ${formal}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA d TYPE ${actual}.
  lcl=>run( ${call} p = d ).`).map(i => i.getMessage());
        expect(issues).to.deep.equal(ok ? [] : ["Method parameter type not compatible, P"]);
      });
    }
  }

  it("ok, a plain assignment converts between the keys", () => {
    const issues = runProgram(`${setup}
DATA a TYPE ty_name.
DATA b TYPE ty_default.
b = a.`);
    expect(issues.length).to.equal(0);
  });
});
