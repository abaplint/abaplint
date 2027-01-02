import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty, f TYPE i, END OF ty.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    DATA s TYPE ty.
    DATA ref TYPE REF TO lcl.
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    METHODS constructor IMPORTING p TYPE i OPTIONAL.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_abstract DEFINITION ABSTRACT.
  PUBLIC SECTION.
    DATA attr TYPE i.
ENDCLASS.
CLASS lcl_abstract IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
`;

function run(abap: string) {
  return runProgram(setup + abap).map(i => i.getMessage());
}

describe("syntax, attribute of NEW class( ) as a target", () => {

  const ok = [
    "NEW lcl( )->attr = 1.",
    "NEW lcl( )->s-f = 1.",
    "NEW lcl( p = 2 )->attr = 1.",
    "NEW lcl( 2 )->attr = 1.",
    "NEW lcl( )->ref->attr = 1.",
    "NEW lcl( )->tab = VALUE #( ( 1 ) ).",
    "CLEAR NEW lcl( )->attr.",
  ];
  for (const abap of ok) {
    it("ok: " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const errors = [
    "NEW lcl( )->nope = 1.",
    "NEW lcl( q = 1 )->attr = 1.",
    "NEW lcl_abstract( )->attr = 1.",
  ];
  for (const abap of errors) {
    it("error: " + abap, () => {
      expect(run(abap).length).to.be.greaterThan(0);
    });
  }

});
