import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const header = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS gen IMPORTING p TYPE p.
    CLASS-METHODS val IMPORTING VALUE(p) TYPE p.
    METHODS constructor IMPORTING p TYPE p.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD gen.
  ENDMETHOD.
  METHOD val.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM packed USING p TYPE p.
ENDFORM.

CONSTANTS ci TYPE i VALUE 1.
CONSTANTS cc TYPE c LENGTH 1 VALUE '1'.
DATA i TYPE i.
DATA int8 TYPE int8.
DATA c TYPE c LENGTH 3.
DATA str TYPE string.
DATA packed TYPE p LENGTH 5 DECIMALS 2.
DATA o TYPE REF TO lcl.

START-OF-SELECTION.
  `;

describe("syntax.ts, literal passed to a parameter of the generic type p", () => {

  const okay: string[] = [
    `lcl=>gen( 1 ).`,
    `lcl=>gen( p = -1 ).`,
    `lcl=>gen( 2147483648 ).`,
    `lcl=>gen( '1' ).`,
    `lcl=>gen( '1.5' ).`,
    `lcl=>gen( p = '1.5' ).`,
    `lcl=>gen( '-1.5' ).`,
    `lcl=>gen( '1.5-' ).`,
    `lcl=>gen( '- 1' ).`,
    `lcl=>gen( '1 -' ).`,
    `lcl=>gen( ' 1 ' ).`,
    `lcl=>gen( '1.' ).`,
    `lcl=>gen( '-.5' ).`,
    `lcl=>gen( '1' & '2' ).`,
    `lcl=>gen( '1234567890123456789012345678901' ).`,
    `lcl=>gen( \`1.5\` ).`,
    `lcl=>gen( '' ).`,
    `lcl=>gen( \`\` ).`,
    `lcl=>gen( space ).`,
    `lcl=>gen( 1 + 1 ).`,
    `lcl=>gen( packed ).`,
    `lcl=>val( 1 ).`,
    `lcl=>val( '1.5' ).`,
    `CALL METHOD lcl=>gen EXPORTING p = 1.`,
    `CALL METHOD lcl=>gen EXPORTING p = '1.5'.`,
    `o = NEW #( 1 ).`,
    `o = NEW #( '1.5' ).`,
    `o = NEW #( p = '1.5' ).`,
    `CREATE OBJECT o EXPORTING p = 1.`,
    `CREATE OBJECT o EXPORTING p = '1.5'.`,
    `PERFORM packed USING 1.`,
    `PERFORM packed USING '1.5'.`,
  ];

  for (const code of okay) {
    it("okay, " + code, () => {
      const issues = runProgram(header + code);
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  const errors: string[] = [
    `lcl=>gen( 'abc' ).`,
    `lcl=>gen( p = 'abc' ).`,
    `lcl=>gen( \`abc\` ).`,
    `lcl=>gen( '1E3' ).`,
    `lcl=>gen( '1,5' ).`,
    `lcl=>gen( '1 2' ).`,
    `lcl=>gen( '1-2' ).`,
    `lcl=>gen( '-1-' ).`,
    `lcl=>gen( '1.2.3' ).`,
    `lcl=>gen( '.' ).`,
    `lcl=>gen( '-' ).`,
    `lcl=>gen( '12345678901234567890123456789012' ).`,
    `lcl=>gen( '1.5'(001) ).`,
    `lcl=>gen( i ).`,
    `lcl=>gen( int8 ).`,
    `lcl=>gen( c ).`,
    `lcl=>gen( str ).`,
    `lcl=>gen( ci ).`,
    `lcl=>gen( cc ).`,
    `DATA(inline) = 1.\n  lcl=>gen( inline ).`,
    `lcl=>val( i ).`,
    `lcl=>val( 'abc' ).`,
    `o = NEW #( 'abc' ).`,
    `o = NEW #( p = 'abc' ).`,
    `o = NEW #( i ).`,
    `CREATE OBJECT o EXPORTING p = 'abc'.`,
    `CREATE OBJECT o EXPORTING p = i.`,
    `PERFORM packed USING 'abc'.`,
    `PERFORM packed USING i.`,
  ];

  for (const code of errors) {
    it("error, " + code, () => {
      const issues = runProgram(header + code);
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
    });
  }

});
