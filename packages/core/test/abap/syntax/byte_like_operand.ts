import {expect} from "chai";
import {runProgram} from "./syntax";

const declarations = `
TYPES: BEGIN OF ENUM ty_enum,
         one,
         two,
       END OF ENUM ty_enum.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS text RETURNING VALUE(r) TYPE string.
    CLASS-METHODS hex RETURNING VALUE(r) TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD text.
  ENDMETHOD.
  METHOD hex.
  ENDMETHOD.
ENDCLASS.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA n TYPE n LENGTH 4.
DATA d TYPE d.
DATA t TYPE t.
DATA i TYPE i.
DATA i8 TYPE int8.
DATA p TYPE p LENGTH 8.
DATA f TYPE f.
DATA dec TYPE decfloat34.
DATA u TYPE utclong.
DATA enum TYPE ty_enum.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA ref TYPE REF TO xstring.
DATA dref TYPE REF TO data.
DATA tab TYPE STANDARD TABLE OF xstring WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF xstring WITH HEADER LINE.
DATA texts TYPE STANDARD TABLE OF string WITH HEADER LINE.
DATA: BEGIN OF chars, a TYPE c LENGTH 4, END OF chars.
DATA: BEGIN OF bytes, a TYPE x LENGTH 4, END OF bytes.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <numeric> TYPE numeric.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <xsequence> TYPE xsequence.
`;

const BIT_NOT = "BIT-NOT only valid for XSTRING or HEX";
const XSTRLEN = "Method parameter type not compatible";

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, the operand of BIT-NOT and the argument of xstrlen( ) are byte-like", () => {
  const invalid = ["c", "s", "n", "d", "t", "i", "i8", "p", "f", "dec", "u", "enum", "ref", "tab", "texts", "chars", "bytes",
    "<clike>", "<numeric>", "sy-datum", "sy-tabix", "chars-a", "'AB'", "`AB`", "1", "CONV string( x )", "lcl=>text( )"];
  for (const operand of invalid) {
    it(`error, BIT-NOT ${operand}`, () => {
      // the parser only takes a constructor expression behind BIT-NOT in parentheses
      const code = operand.startsWith("CONV") ? `( ${operand} )` : operand;
      expect(messages(`x = BIT-NOT ${code}.`)).to.deep.equal([BIT_NOT]);
    });
    it(`error, xstrlen( ${operand} )`, () => {
      expect(messages(`i = xstrlen( ${operand} ).`)).to.deep.equal([XSTRLEN]);
    });
  }

  const valid = ["x", "xs", "x+1(2)", "bytes-a", "ref->*", "dref->*", "head", "tab[ 1 ]", "lcl=>hex( )",
    "<any>", "<data>", "<simple>", "<x>", "<xsequence>"];
  for (const operand of valid) {
    it(`ok, BIT-NOT ${operand}`, () => {
      expect(messages(`x = BIT-NOT ${operand}.`)).to.deep.equal([]);
    });
    it(`ok, xstrlen( ${operand} )`, () => {
      expect(messages(`i = xstrlen( ${operand} ).`)).to.deep.equal([]);
    });
  }

  const positions = [
    "x = BIT-NOT BIT-NOT c.",
    "x = BIT-NOT ( c ).",
    "x = BIT-NOT ( BIT-NOT c ).",
    "x = ( BIT-NOT c ).",
    "x = x BIT-AND BIT-NOT c.",
    "x = BIT-NOT c BIT-AND x.",
    "DATA(y) = BIT-NOT c.",
    "s = BIT-NOT c && 'a'.",
    "IF BIT-NOT c = x.\nENDIF.",
  ];
  for (const code of positions) {
    it(`error, reported once, ${code}`, () => {
      expect(messages(code)).to.deep.equal([BIT_NOT]);
    });
  }

  it("the right operand of BIT-AND keeps its message", () => {
    expect(messages("x = BIT-NOT x BIT-AND c.")).to.deep.equal(["Operator only valid for XSTRING or HEX"]);
  });

  it("ok, xstrlen( ) in a condition", () => {
    expect(messages("IF xstrlen( xs ) > 1.\nENDIF.")).to.deep.equal([]);
  });
});
