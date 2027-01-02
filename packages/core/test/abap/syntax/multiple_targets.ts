import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
CLASS lcl_super DEFINITION.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.

TYPES: BEGIN OF ty_a,
         a TYPE i,
       END OF ty_a.
TYPES: BEGIN OF ty_x,
         x TYPE i,
       END OF ty_x.

DATA t TYPE ty_a.
DATA t2 TYPE ty_a.
DATA w TYPE ty_x.
DATA super TYPE REF TO lcl_super.
DATA sub TYPE REF TO lcl_sub.
DATA data TYPE REF TO data.
DATA ref TYPE REF TO ty_x.
DATA s TYPE string.
DATA i TYPE i.
DATA date TYPE d.
DATA time TYPE t.
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.

START-OF-SELECTION.
`;

describe("syntax.ts, assignment to several targets", () => {
  const valid = [
    `t = w = VALUE #( x = 1 ).`,
    `w = t = VALUE #( a = 1 ).`,
    `t = t2 = w = VALUE #( x = 1 ).`,
    `t = w = CORRESPONDING #( t2 ).`,
    `super = sub = NEW #( ).`,
    `super = sub = CAST #( super ).`,
    `data = ref = NEW #( x = 1 ).`,
    `data = ref = REF #( w ).`,
    `s = i = CONV #( '1' ).`,
    `i = w-x = COND #( WHEN s = \`a\` THEN 1 ).`,
    `time = s = date.`,
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(runProgram(declarations + code)).to.deep.equal([]);
    });
  }

  const invalid = [
    {code: `t = w = VALUE #( a = 1 ).`, message: "field a does not exist in structure"},
    {code: `t = w = t2 = VALUE #( x = 1 ).`, message: "field x does not exist in structure"},
    {code: `sub = super = NEW lcl_sub( ).`, message: "Incompatible types"},
    {code: `sub = super = NEW #( ).`, message: "Incompatible types"},
    {code: `i = tab = VALUE #( ( \`a\` ) ).`, message: "Incompatible types"},
    {code: `tab = i = 2.`, message: "Incompatible types"},
    {code: `i = i = tab = VALUE #( ).`, message: "Incompatible types"},
  ];

  for (const test of invalid) {
    it(`error, ${test.code}`, () => {
      const issues = runProgram(declarations + test.code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain(test.message);
    });
  }
});
