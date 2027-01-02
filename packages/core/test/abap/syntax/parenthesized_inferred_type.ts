import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
TYPES: BEGIN OF ty_s, a TYPE i, b TYPE string, END OF ty_s.
TYPES: BEGIN OF ty_s2, a TYPE i, END OF ty_s2.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING it TYPE ty OPTIONAL is TYPE ty_s2 OPTIONAL.
    METHODS single IMPORTING it TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD single.
  ENDMETHOD.
ENDCLASS.
DATA log_handle TYPE i.
DATA log_handles TYPE ty.
DATA i TYPE i.
DATA c TYPE c LENGTH 4.
DATA s TYPE ty_s.
DATA s2 TYPE ty_s2.
DATA o TYPE REF TO lcl.
DATA r TYPE REF TO i.
START-OF-SELECTION.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, inferred constructor expression in parentheses", () => {
  // the type of # is derived from the target, the same as without the parentheses
  const valid = [
    `log_handles = ( VALUE #( ( log_handle ) ) ).`,
    `log_handles = ( ( VALUE #( ( log_handle ) ) ) ).`,
    `log_handles = ( VALUE #( ( c ) ) ).`,
    `i = ( CONV #( c ) ).`,
    `i = ( ( CONV #( c ) ) ).`,
    `i = ( CONV #( c ) + 1 ).`,
    `s2 = ( CORRESPONDING #( s ) ).`,
    `o = ( NEW #( ) ).`,
    `i = ( COND #( WHEN c IS INITIAL THEN 1 ) ).`,
    `i = ( REDUCE #( INIT x = 0 FOR wa IN log_handles NEXT x = x + wa ) ).`,
    `i = ( SWITCH #( c WHEN 'A' THEN 1 ) ).`,
    `r = ( REF #( i ) ).`,
    `i = ( EXACT #( c ) ).`,
    `o->m( it = ( VALUE #( ( 1 ) ) ) ).`,
    `o->m( it = ( ( VALUE #( ( 1 ) ) ) ) ).`,
    `o->m( is = ( CORRESPONDING #( s ) ) ).`,
    `o->single( ( VALUE #( ( 1 ) ) ) ).`,
    `o->single( ( ( VALUE #( ( 1 ) ) ) ) ).`,
    `CALL METHOD o->m EXPORTING it = ( VALUE #( ( 1 ) ) ).`,
    `CALL METHOD o->single( ( VALUE #( ( 1 ) ) ) ).`,
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  // the parentheses do not change the result, also when there is an error
  const same: {parens: string, plain: string}[] = [
    {parens: `DATA(x) = ( VALUE #( ( 1 ) ) ).`, plain: `DATA(x) = VALUE #( ( 1 ) ).`},
    {parens: `log_handles = ( VALUE #( ( nonexisting ) ) ).`, plain: `log_handles = VALUE #( ( nonexisting ) ).`},
    {parens: `o->m( it = ( VALUE #( ( nonexisting ) ) ) ).`, plain: `o->m( it = VALUE #( ( nonexisting ) ) ).`},
    {parens: `READ TABLE ( VALUE #( ( 1 ) ) ) INDEX 1 INTO i.`, plain: `READ TABLE VALUE #( ( 1 ) ) INDEX 1 INTO i.`},
  ];

  for (const t of same) {
    it(`same as without parentheses, ${t.parens}`, () => {
      const plain = messages(t.plain);
      expect(plain.length).to.be.greaterThan(0);
      expect(messages(t.parens)).to.deep.equal(plain);
    });
  }

  // a parenthesized operand of a calculation has no target type to infer from
  const errors = [
    `i = 2 * ( CONV #( c ) ).`,
    `i = - ( CONV #( c ) ).`,
  ];

  for (const code of errors) {
    it(`error, ${code}`, () => {
      expect(messages(code).length).to.be.greaterThan(0);
    });
  }
});
