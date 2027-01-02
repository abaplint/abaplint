import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const DEFINITIONS = `
TYPES ty_packed TYPE p LENGTH 8 DECIMALS 2.
TYPES: BEGIN OF ty_flat,
         txt TYPE c LENGTH 3,
         num TYPE n LENGTH 2,
       END OF ty_flat.
TYPES: BEGIN OF ty_mixed,
         txt TYPE c LENGTH 3,
         int TYPE i,
       END OF ty_mixed.
TYPES: BEGIN OF ENUM ty_enum,
         one,
         two,
       END OF ENUM ty_enum.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS raised EXPORTING VALUE(p) TYPE i.
    METHODS constructor IMPORTING p TYPE i.
    METHODS run.
    CLASS-METHODS int IMPORTING p TYPE i.
    CLASS-METHODS int_value IMPORTING VALUE(p) TYPE i.
    CLASS-METHODS int8 IMPORTING p TYPE int8.
    CLASS-METHODS packed IMPORTING p TYPE ty_packed.
    CLASS-METHODS float IMPORTING p TYPE f.
    CLASS-METHODS dec16 IMPORTING p TYPE decfloat16.
    CLASS-METHODS dec34 IMPORTING p TYPE decfloat34.
    CLASS-METHODS generic_numeric IMPORTING p TYPE numeric.
    CLASS-METHODS generic_packed IMPORTING p TYPE p.
    CLASS-METHODS generic_decfloat IMPORTING p TYPE decfloat.
    CLASS-METHODS text IMPORTING p TYPE string.
ENDCLASS.

DATA txt TYPE c LENGTH 10.
DATA hex TYPE x LENGTH 2.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA num TYPE n LENGTH 5.
DATA dat TYPE d.
DATA tim TYPE t.
DATA int TYPE i.
DATA large TYPE int8.
DATA packed TYPE p LENGTH 5 DECIMALS 1.
DATA float TYPE f.
DATA dec34 TYPE decfloat34.
DATA flat TYPE ty_flat.
DATA mixed TYPE ty_mixed.
DATA stamp TYPE utclong.
DATA enum TYPE ty_enum.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA ref TYPE REF TO i.
DATA obj TYPE REF TO lcl.
`;

const IMPLEMENTATION = `
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD run.
    RAISE EVENT raised EXPORTING p = $EVENT$.
  ENDMETHOD.
  METHOD int.
  ENDMETHOD.
  METHOD int_value.
  ENDMETHOD.
  METHOD int8.
  ENDMETHOD.
  METHOD packed.
  ENDMETHOD.
  METHOD float.
  ENDMETHOD.
  METHOD dec16.
  ENDMETHOD.
  METHOD dec34.
  ENDMETHOD.
  METHOD generic_numeric.
  ENDMETHOD.
  METHOD generic_packed.
  ENDMETHOD.
  METHOD generic_decfloat.
  ENDMETHOD.
  METHOD text.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
`;

function run(statements: string, event = "int"): string[] {
  const code = DEFINITIONS + IMPLEMENTATION.replace("$EVENT$", event) + statements;
  return runProgram(code).map(i => i.getMessage());
}

const METHODS = ["int", "int_value", "int8", "packed", "float", "dec16", "dec34",
  "generic_numeric", "generic_packed", "generic_decfloat"];

const CONVERTIBLE = ["txt", "txt+2(3)", "hex", "str", "xstr", "num", "dat", "tim", "int", "large", "packed", "float",
  "dec34", "flat", "flat-txt", "'12'", "CONV string( int )", "( txt )", "int + 1", "- txt"];

const NOT_CONVERTIBLE = ["mixed", "stamp", "enum", "tab", "ref", "obj"];

describe("syntax.ts, actual parameter in parentheses for a numeric parameter", () => {

  for (const method of METHODS) {
    it(`ok, ${method}, operands convertible to a number`, () => {
      for (const operand of CONVERTIBLE) {
        expect(run(`lcl=>${method}( ( ${operand} ) ).`), operand).to.deep.equal([]);
      }
    });

    it(`error, ${method}, operands not convertible to a number`, () => {
      for (const operand of NOT_CONVERTIBLE) {
        expect(run(`lcl=>${method}( ( ${operand} ) ).`), operand).to.deep.equal(["Method parameter type not compatible"]);
      }
    });
  }

  it("ok, named parameter", () => {
    expect(run(`
lcl=>int( p = ( txt ) ).
lcl=>int( EXPORTING p = ( str ) ).
CALL METHOD lcl=>int EXPORTING p = ( hex ).`)).to.deep.equal([]);
  });

  it("ok, constructor", () => {
    expect(run(`
obj = NEW lcl( ( txt ) ).
obj = NEW #( p = ( hex ) ).
CREATE OBJECT obj EXPORTING p = ( str ).`)).to.deep.equal([]);
  });

  it("ok, event parameter", () => {
    expect(run(``, "( txt )")).to.deep.equal([]);
  });

  it("error, without parentheses", () => {
    expect(run(`lcl=>int( txt ).`)).to.deep.equal(["Method parameter type not compatible"]);
    expect(run(`lcl=>int( p = hex ).`)).to.deep.equal(["Method parameter type not compatible, P"]);
    expect(run(`obj = NEW lcl( txt ).`)).to.deep.equal(["NEW parameter type not compatible"]);
    expect(run(`CREATE OBJECT obj EXPORTING p = str.`)).to.deep.equal([`constructor parameter "P" type not compatible`]);
    expect(run(``, "txt").length).to.equal(1);
  });

  it("error, string and bit expressions cannot be calculated with", () => {
    for (const operand of ["txt && txt", "boolc( int = 1 )", "xsdbool( int = 1 )", "bit-set( 1 )", "BIT-NOT hex"]) {
      expect(run(`lcl=>int( ( ${operand} ) ).`), operand).to.deep.equal(["Method parameter type not compatible"]);
    }
  });

  it("error, the parameter is not numeric", () => {
    expect(run(`lcl=>text( ( txt ) ).`)).to.deep.equal(["Method parameter type not compatible"]);
  });

});
