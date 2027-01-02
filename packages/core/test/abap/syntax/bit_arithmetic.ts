import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";

const declarations = `
TYPES: BEGIN OF ty_struc,
         field TYPE i,
       END OF ty_struc.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(result) TYPE ty_struc.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA s TYPE string.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
`;

const MIXED = "Bit operations cannot be combined with an arithmetic calculation";

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, bit operations in an arithmetic calculation", () => {
  const errors = [
    // behind a leading sign
    `x = - bit-set( 1 ).`,
    `x = + bit-set( 1 ).`,
    `x = + boolx( bool = i = 1 bit = 1 ).`,
    `x = - BIT-NOT x.`,
    `x = - - BIT-NOT x.`,
    `x = - BIT-NOT bit-set( 1 ).`,
    `x = - ( BIT-NOT x ).`,
    `x = - ( x BIT-AND x ).`,
    `x = - ( ( x BIT-OR x ) ).`,
    `x = - x BIT-AND x.`,
    `x = - boolx( bool = i = 1 bit = 1 ) BIT-OR x.`,
    `i = - bit-set( 1 ).`,
    // operand of an arithmetic operator
    `x = 1 + bit-set( 1 ).`,
    `x = 1 + boolx( bool = i = 1 bit = 1 ).`,
    `x = 1 + BIT-NOT x.`,
    `x = bit-set( 1 ) + 1.`,
    `x = boolx( bool = i = 1 bit = 1 ) + 1.`,
    `x = BIT-NOT x + 1.`,
    `x = ( bit-set( 1 ) ) + 1.`,
    `x = x * bit-set( 1 ).`,
    `x = x DIV bit-set( 1 ).`,
    `x = x MOD ( BIT-NOT x ).`,
    `x = x ** bit-set( 1 ).`,
    `x = ( x BIT-AND x ) + ( x BIT-AND x ).`,
    `x = 1 + ( 2 * ( x BIT-OR x ) ).`,
    `x = x BIT-AND x + 1.`,
    `x = x + x BIT-AND x.`,
    `x = x BIT-XOR x DIV 2.`,
    `x = CONV i( x ) + ( x BIT-AND x ).`,
    `x = CONV xstring( x ) BIT-AND x + 1.`,
    `i = lcl=>get( )-field + ( x BIT-AND x ).`,
    // a calculation as the operand of a bit operator
    `x = x BIT-AND - x.`,
    `x = x BIT-AND ( x + 1 ).`,
    `x = ( - x ) BIT-AND x.`,
    `x = ( x + 1 ) BIT-OR x.`,
    `x = BIT-NOT ( x + 1 ).`,
    `x = BIT-NOT ( - x ).`,
    // other positions
    `i = abs( - bit-set( 1 ) ).`,
    `s = |{ 1 + bit-set( 1 ) }|.`,
    `i = tab[ 1 + bit-set( 1 ) ].`,
    `IF x + ( BIT-NOT x ) = 1.
ENDIF.`,
    `x = COND #( WHEN i = 1 THEN 1 + bit-set( 1 ) ).`,
    `DATA(y) = - bit-set( 1 ).`,
    // calculation assignments
    `x += bit-set( 1 ).`,
    `x += BIT-NOT x.`,
    `x *= ( x BIT-AND x ).`,
    `x -= boolx( bool = i = 1 bit = 1 ).`,
    `x += 1 + bit-set( 1 ).`,
  ];
  for (const code of errors) {
    it(`error, ${code}`, () => {
      expect(messages(code)).to.deep.equal([MIXED]);
    });
  }

  const unknownField = [
    `x = - boolx( bool = nonexisting = 1 bit = 1 ).`,
    `x = - boolx( bool = i = 1 bit = nonexisting ).`,
    `x = - bit-set( nonexisting ).`,
    `x = - BIT-NOT bit-set( nonexisting ).`,
    `x = - ( boolx( bool = nonexisting = 1 bit = 1 ) ).`,
    `x = 1 + boolx( bool = nonexisting = 1 bit = 1 ).`,
    `x = bit-set( 1 ) + nonexisting.`,
  ];
  for (const code of unknownField) {
    it(`error, the operands are still checked, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(2);
      expect(found[0]).to.equal(MIXED);
      expect(found[1]).to.contain(`"nonexisting" not found`);
    });
  }

  const valid = [
    `x = bit-set( 1 ).`,
    `x = boolx( bool = i = 1 bit = 1 ).`,
    `x = BIT-NOT x.`,
    `x = BIT-NOT BIT-NOT x.`,
    `x = BIT-NOT bit-set( 1 ).`,
    `x = ( BIT-NOT x ).`,
    `x = bit-set( 1 ) BIT-OR x.`,
    `x = BIT-NOT ( x BIT-AND x ).`,
    `x = x BIT-AND BIT-NOT x.`,
    `x = ( x BIT-AND x ) BIT-OR ( BIT-NOT x ).`,
    `x = - x.`,
    `x = - ( x ).`,
    `x = - xs.`,
    `x = x + 1.`,
    `x = xs + xs.`,
    `x += 1.`,
    `x += xs.`,
    // the arguments are expressions of their own
    `x = bit-set( - 1 ) BIT-XOR x.`,
    `x = x BIT-AND bit-set( i + 1 ).`,
    `x = bit-set( xstrlen( xs ) + 1 ).`,
    `x = boolx( bool = i + 1 = 2 bit = 1 ) BIT-OR x.`,
    `x = - CONV xstring( BIT-NOT x ).`,
    `x = 1 + CONV xstring( x BIT-AND x ).`,
    `x = CONV xstring( bit-set( 1 ) ) + 1.`,
    `x = x BIT-AND CONV xstring( x + 1 ).`,
    `x = - COND xstring( WHEN i = 1 THEN BIT-NOT x ).`,
    `x = 1 + COND i( WHEN x BIT-AND x = x THEN 1 ).`,
    `x += CONV xstring( BIT-NOT x ).`,
  ];
  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  it("the same is reported when the syntax check runs again", () => {
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", declarations + `x = 1 + ( 2 * bit-set( 1 ) ).`)).parse();
    const obj = reg.getFirstObject() as ABAPObject;
    for (let run = 0; run < 2; run++) {
      obj.syntaxResult = undefined;
      const found = new SyntaxLogic(reg, obj).run().issues.map(i => i.getMessage());
      expect(found).to.deep.equal([MIXED]);
    }
  });
});
