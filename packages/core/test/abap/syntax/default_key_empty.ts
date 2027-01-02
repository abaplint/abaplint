import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES integers TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
TYPES char1 TYPE c LENGTH 1.
TYPES hex5 TYPE x LENGTH 5.
TYPES: BEGIN OF ENUM enum_i, e1, e2, END OF ENUM enum_i.
TYPES: BEGIN OF ENUM enum_c BASE TYPE char1, f1 VALUE IS INITIAL, f2 VALUE 'A', END OF ENUM enum_c.
TYPES: BEGIN OF stru_i, i TYPE i, END OF stru_i.
TYPES: BEGIN OF stru_c, i TYPE i, c TYPE c LENGTH 2, END OF stru_c.
TYPES: BEGIN OF nested_i, j TYPE i, sub TYPE stru_i, END OF nested_i.
TYPES: BEGIN OF nested_c, j TYPE i, sub TYPE stru_c, END OF nested_c.
TYPES: BEGIN OF with_table, j TYPE i, t TYPE strings, END OF with_table.
TYPES BEGIN OF include_i.
TYPES j TYPE i.
INCLUDE TYPE stru_i AS grp.
TYPES END OF include_i.
TYPES BEGIN OF include_c.
TYPES j TYPE i.
INCLUDE TYPE stru_c AS grp.
TYPES END OF include_c.
`;

// the default key is empty
const emptyKey = {
  components: ["i", "int8", "f", "p LENGTH 5", "decfloat16", "decfloat34", "utclong", "REF TO data", "REF TO object",
    "strings", "integers", "enum_i", "stru_i", "nested_i", "with_table"],
  rows: ["stru_i", "nested_i", "with_table", "include_i", "strings", "integers"],
};

// the default key has components, or is the whole row
const filledKey = {
  components: ["c LENGTH 1", "n LENGTH 2", "d", "t", "string", "x LENGTH 1", "xstring", "enum_c", "stru_c", "nested_c"],
  rows: ["stru_c", "nested_c", "include_c", "i", "f", "string", "d", "hex5", "utclong", "enum_i", "enum_c", "REF TO data"],
};

const PERFORM = "PERFORM parameter type not compatible, p";
const METHOD = "Method parameter type not compatible, P";

function run(row: string, abap: string): string[] {
  return runProgram(`${setup}
${row}
TYPES default_key TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES empty_key TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
${abap}`).map(i => i.getMessage());
}

function component(type: string): string {
  return `TYPES: BEGIN OF ty, a TYPE i, b TYPE ${type}, END OF ty.`;
}

function perform(actual: string, formal: string, kind = "USING"): string {
  return `DATA d TYPE ${actual}.
PERFORM foo ${kind} d.
FORM foo ${kind} p TYPE ${formal}.
ENDFORM.`;
}

function method(actual: string, formal: string, kind: string): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run ${kind} p TYPE ${formal}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
DATA d TYPE ${actual}.
START-OF-SELECTION.
  lcl=>run( ${kind === "IMPORTING" ? "EXPORTING" : "CHANGING"} p = d ).`;
}

describe("syntax, a default key without components is compatible with the empty key", () => {
  for (const [set, ok] of [[emptyKey, true], [filledKey, false]] as const) {
    const rows = [
      ...set.components.map(c => ({name: `component ${c}`, row: component(c)})),
      ...set.rows.map(r => ({name: `row ${r}`, row: `TYPES ty TYPE ${r}.`})),
    ];
    for (const {name, row} of rows) {
      for (const [actual, formal] of [["default_key", "empty_key"], ["empty_key", "default_key"]]) {
        it(`${ok ? "ok" : "error"}, ${actual} for ${formal}, ${name}`, () => {
          for (const kind of ["USING", "CHANGING", "TABLES"]) {
            expect(run(row, perform(actual, formal, kind)), kind).to.deep.equal(ok ? [] : [PERFORM]);
          }
          for (const kind of ["IMPORTING", "CHANGING"]) {
            expect(run(row, method(actual, formal, kind)), kind).to.deep.equal(ok ? [] : [METHOD]);
          }
        });
      }
    }
  }

  for (const [type, ok] of [["i", true], ["string", false]] as const) {
    it(`${ok ? "ok" : "error"}, the table is a component, other component ${type}`, () => {
      expect(run(component(type), `TYPES: BEGIN OF s1, t TYPE default_key, END OF s1.
TYPES: BEGIN OF s2, t TYPE empty_key, END OF s2.
${perform("s1", "s2")}`)).to.deep.equal(ok ? [] : [PERFORM]);
    });

    it(`${ok ? "ok" : "error"}, the table is the row of a table, other component ${type}`, () => {
      expect(run(component(type), `TYPES t1 TYPE STANDARD TABLE OF default_key WITH EMPTY KEY.
TYPES t2 TYPE STANDARD TABLE OF empty_key WITH EMPTY KEY.
${perform("t1", "t2")}`)).to.deep.equal(ok ? [] : [PERFORM]);
    });
  }

  it("ok, a void component, the components of the default key are not known", () => {
    expect(run(component("void_type"), perform("default_key", "empty_key"))).to.deep.equal([]);
  });

  it("error, a void row", () => {
    expect(run("TYPES ty TYPE void_type.", perform("empty_key", "default_key"))).to.deep.equal([PERFORM]);
  });

  it("error, a void component next to a character-like one", () => {
    expect(run("TYPES: BEGIN OF ty, a TYPE void_type, b TYPE string, END OF ty.",
               perform("default_key", "empty_key"))).to.deep.equal([PERFORM]);
  });

  it("error, both keys are empty, the rows are different", () => {
    expect(run(component("i"), `TYPES: BEGIN OF other, a TYPE i, END OF other.
TYPES other_key TYPE STANDARD TABLE OF other WITH DEFAULT KEY.
${perform("other_key", "empty_key")}`)).to.deep.equal([PERFORM]);
  });

  it("error, the empty key for a key with components", () => {
    expect(run(component("i"), `TYPES key_a TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a.
${perform("empty_key", "key_a")}`)).to.deep.equal([PERFORM]);
  });
});
