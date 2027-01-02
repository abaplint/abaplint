import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, casts with ?= and MOVE ... ?TO", () => {
  const abap = (statement: string) => `
INTERFACE lif.
ENDINTERFACE.
INTERFACE lif_other.
ENDINTERFACE.
CLASS lcl_1 DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE REF TO lcl_1.
    METHODS get RETURNING VALUE(result) TYPE REF TO lcl_1.
ENDCLASS.
CLASS lcl_1 IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_2 DEFINITION INHERITING FROM lcl_1.
  PUBLIC SECTION.
    INTERFACES lif.
ENDCLASS.
CLASS lcl_2 IMPLEMENTATION.
ENDCLASS.
DATA o1 TYPE REF TO lcl_1.
DATA o2 TYPE REF TO lcl_2.
DATA i1 TYPE REF TO lif.
DATA i2 TYPE REF TO lif_other.
DATA obj TYPE REF TO object.
DATA dref TYPE REF TO data.
DATA iref TYPE REF TO i.
DATA int TYPE i.
DATA tab TYPE STANDARD TABLE OF REF TO lcl_1 WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF REF TO lcl_1 WITH DEFAULT KEY WITH HEADER LINE.
DATA head2 TYPE STANDARD TABLE OF REF TO lcl_2 WITH DEFAULT KEY WITH HEADER LINE.
DATA: BEGIN OF struc,
        o1 TYPE REF TO lcl_1,
        o2 TYPE REF TO lcl_2,
      END OF struc.
FIELD-SYMBOLS <o1> TYPE REF TO lcl_1.
FIELD-SYMBOLS <o2> TYPE REF TO lcl_2.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
START-OF-SELECTION.
  ${statement}`;

  // source and target
  const valid: [string, string][] = [
    ["o1", "o2"],
    ["o2", "o1"],
    ["o1", "o1"],
    ["o1", "i1"],
    ["i1", "o1"],
    ["i1", "o2"],
    ["i1", "i2"],
    ["obj", "o2"],
    ["obj", "i1"],
    ["o1", "obj"],
    ["dref", "iref"],
    ["iref", "dref"],
    ["o1->attr", "o2"],
    ["o1->get( )", "o2"],
    ["o1->attr->get( )", "o2"],
    ["struc-o1", "struc-o2"],
    ["head", "o2"],
    ["o1", "head2"],
    ["head", "head2"],
    ["<o1>", "<o2>"],
    ["<any>", "o2"],
    ["o1", "<any>"],
    ["<data>", "iref"],
  ];

  const invalid: [string, string][] = [
    ["int", "o1"],
    ["o1", "int"],
    ["'a'", "o1"],
    ["dref", "o1"],
    ["o1", "dref"],
    ["tab", "o1"],
    ["o1", "tab"],
    ["struc", "o1"],
  ];

  for (const [source, target] of valid) {
    for (const statement of [`MOVE ${source} ?TO ${target}.`, `${target} ?= ${source}.`]) {
      it(statement, () => {
        expect(runProgram(abap(statement)).map(i => i.getMessage())).to.deep.equal([]);
      });
    }
  }

  for (const [source, target] of invalid) {
    for (const statement of [`MOVE ${source} ?TO ${target}.`, `${target} ?= ${source}.`]) {
      it(statement + " expected to be an error", () => {
        expect(runProgram(abap(statement)).map(i => i.getMessage())).to.deep.equal(["Incompatible types"]);
      });
    }
  }

  it("chained", () => {
    expect(runProgram(abap("MOVE: o1 ?TO o2, obj ?TO i1.")).length).to.equal(0);
    expect(runProgram(abap("MOVE o1 ?TO: o2, i1.")).length).to.equal(0);
  });

  it("lower case", () => {
    expect(runProgram(abap("move o1 ?to o2.")).length).to.equal(0);
  });

  it("no cast, expected to be an error", () => {
    for (const statement of ["MOVE o1 TO o2.", "o2 = o1."]) {
      expect(runProgram(abap(statement)).map(i => i.getMessage())).to.deep.equal(["Incompatible types"], statement);
    }
  });

});
