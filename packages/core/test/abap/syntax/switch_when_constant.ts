import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS one TYPE i VALUE 1.
    CLASS-DATA two TYPE i READ-ONLY.
    CLASS-METHODS num RETURNING VALUE(result) TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD num.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.

INTERFACE lif.
  CONSTANTS three TYPE i VALUE 3.
ENDINTERFACE.

CONSTANTS co TYPE c LENGTH 4 VALUE 'abcd'.
CONSTANTS: BEGIN OF cs, a TYPE i VALUE 1, END OF cs.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA i TYPE i.
DATA r TYPE i.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
FIELD-SYMBOLS <fs> TYPE i.
DATA o TYPE REF TO lcl.

START-OF-SELECTION.
`;

describe("syntax.ts, the operands after WHEN of SWITCH are literals or constants", () => {
  const invalid = [
    "r = SWITCH #( i WHEN i THEN 1 ).",
    "r = SWITCH #( i WHEN 1 THEN 2 WHEN i THEN 3 ).",
    "r = SWITCH #( i WHEN 1 OR i THEN 1 ).",
    "r = SWITCH #( i WHEN lcl=>two THEN 1 ).",
    "r = SWITCH #( i WHEN sy-index THEN 1 ).",
    "r = SWITCH #( c WHEN c+1(1) THEN 1 ).",
    "r = SWITCH #( c WHEN co+1(1) THEN 1 ).",
    "r = SWITCH #( c WHEN text-001 THEN 1 ).",
    "r = SWITCH #( i WHEN strlen( s ) THEN 1 ).",
    "r = SWITCH #( s WHEN to_upper( s ) THEN 1 ).",
    "r = SWITCH #( c WHEN boolc( i = 1 ) THEN 1 ).",
    "r = SWITCH #( i WHEN lcl=>num( ) THEN 1 ).",
    "r = SWITCH #( i WHEN CONV i( 1 ) THEN 1 ).",
    "r = SWITCH #( i WHEN itab[ 1 ] THEN 1 ).",
    "r = SWITCH #( i WHEN i + 1 THEN 1 ).",
    "r = SWITCH #( s WHEN s && s THEN 1 ).",
    "r = SWITCH #( s WHEN |a| THEN 1 ).",
    "r = SWITCH #( i WHEN <fs> THEN 1 ).",
  ];
  for (const code of invalid) {
    it(`${code} is an error`, () => {
      const messages = runProgram(declarations + code).map(issue => issue.getMessage());
      expect(messages.length).to.equal(1, messages.join(", "));
      expect(messages[0]).to.contain("WHEN");
    });
  }

  const valid = [
    "r = SWITCH #( i WHEN 1 OR -1 THEN 1 ).",
    "r = SWITCH #( s WHEN `a` OR 'b' THEN 1 ).",
    "r = SWITCH #( c WHEN 'a' & 'b' THEN 1 ).",
    "r = SWITCH #( c WHEN 'a'(001) THEN 1 ).",
    "r = SWITCH #( c WHEN co THEN 1 ).",
    "r = SWITCH #( i WHEN cs-a THEN 1 ).",
    "r = SWITCH #( i WHEN lcl=>one THEN 1 ).",
    "r = SWITCH #( i WHEN lcl_sub=>one THEN 1 ).",
    "r = SWITCH #( i WHEN lif=>three THEN 1 ).",
    "r = SWITCH #( i WHEN o->one THEN 1 ).",
    "r = SWITCH #( c WHEN space THEN 1 ).",
    "r = SWITCH #( c WHEN abap_true THEN 1 ).",
    "r = SWITCH #( i + 1 WHEN 1 THEN i ).",
    "r = SWITCH #( strlen( s ) WHEN 1 THEN strlen( s ) ).",
    "r = SWITCH #( i WHEN 1 THEN lcl=>num( ) ELSE i ).",
    "r = SWITCH #( i WHEN cl_void=>const THEN 1 ).",
    `CASE i.
  WHEN i OR lcl=>num( ).
ENDCASE.`,
  ];
  for (const code of valid) {
    it(`${code} is fine`, () => {
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
