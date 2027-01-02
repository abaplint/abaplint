import {expect} from "chai";
import {MemoryFile, Registry, SyntaxLogic} from "../../../src";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {IReference, ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {PackedType} from "../../../src/abap/types/basic";
import {ABAPObject} from "../../../src/objects/_abap_object";

const DECLARATIONS = `REPORT zfoo.
TYPES: BEGIN OF chl, a TYPE c LENGTH 3, b TYPE d, END OF chl.
TYPES: BEGIN OF mix, a TYPE c LENGTH 3, b TYPE i, END OF mix.
TYPES: BEGIN OF dee, a TYPE c LENGTH 3, b TYPE string, END OF dee.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES p5 TYPE p LENGTH 5 DECIMALS 2.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-EVENTS ev EXPORTING VALUE(q) TYPE p.
    CLASS-METHODS pack IMPORTING q TYPE p.
    CLASS-METHODS val IMPORTING VALUE(q) TYPE p.
    CLASS-METHODS func IMPORTING q TYPE p RETURNING VALUE(r) TYPE i.
    CLASS-METHODS fire.
    METHODS constructor IMPORTING q TYPE p.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD pack.
  ENDMETHOD.
  METHOD val.
  ENDMETHOD.
  METHOD func.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD fire.
    RAISE EVENT ev EXPORTING q = CONV #( sy-index ).
  ENDMETHOD.
ENDCLASS.

DATA: i TYPE i, i8 TYPE int8, p5 TYPE p5, f TYPE f, d16 TYPE decfloat16, d34 TYPE decfloat34.
DATA: c3 TYPE c LENGTH 3, c15 TYPE c LENGTH 15, c16 TYPE c LENGTH 16, n3 TYPE n LENGTH 3, n16 TYPE n LENGTH 16.
DATA: d TYPE d, t TYPE t, s TYPE string, x2 TYPE x LENGTH 2, xs TYPE xstring, utc TYPE utclong.
DATA: chl TYPE chl, mix TYPE mix, dee TYPE dee, en TYPE en, ref TYPE REF TO i, obj TYPE REF TO lcl.
DATA itab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA hpack TYPE STANDARD TABLE OF p5 WITH HEADER LINE.
DATA hmix TYPE STANDARD TABLE OF mix WITH HEADER LINE.
FIELD-SYMBOLS: <num> TYPE numeric, <c> TYPE c, <any> TYPE any, <p> TYPE p.

START-OF-SELECTION.
`;

function registry(code: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", DECLARATIONS + code)).parse();
  const parser = reg.findIssues().filter(f => f.getKey() === "parser_error");
  expect(parser.map(f => f.getMessage()), code).to.deep.equal([]);
  return reg;
}

function check(code: string): string[] {
  return registry(code).findIssues().filter(f => f.getKey() === "check_syntax").map(f => f.getMessage());
}

/** length and decimals of the packed number the # stands for */
function inferred(code: string): string {
  const reg = registry(code);
  const references: IReference[] = [];
  const visit = (node: ReturnType<ReturnType<SyntaxLogic["run"]>["spaghetti"]["getTop"]>): void => {
    references.push(...node.getData().references);
    node.getChildren().forEach(visit);
  };
  visit(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());

  const row = DECLARATIONS.split("\n").length;
  const found = references.filter(r => r.referenceType === ReferenceType.InferredType && r.position.getStart().getRow() === row);
  expect(found.length, code).to.equal(1);
  const type = (found[0].resolved as TypedIdentifier).getType();
  return type instanceof PackedType ? `${type.getLength()}/${type.getDecimals()}` : type.constructor.name;
}

describe("syntax, CONV #( ) for a parameter of the generic type p", () => {

  const operands = [
    "i", "i8", "p5", "f", "d16", "d34", "c3", "c16", "n3", "n16", "d", "t", "s", "x2", "xs", "chl", "chl-b", "mix-b",
    "1", "-5", "'1'", "'1.5'", "`1`", "''", "3000000000", "<num>", "<c>", "<any>", "<p>", "ref->*", "head", "hpack",
    "i + 1", "p5 * i", "c3 && c3", "|1|", "- i", "x2 + 1", "c3+1(1)", "c3+1(i)", "itab[ 1 ]", "sy-index", "strlen( s )",
    "abs( p5 )", "to_upper( s )", "lcl=>func( 1 )", "xsdbool( i = 1 )", "boolc( i = 1 )", "LET z = i IN z", "CONV #( s )",
    "CONV i( s )", "COND #( WHEN i = 1 THEN 1 )",
  ];
  for (const operand of operands) {
    it("fine, " + operand, () => {
      expect(check(`lcl=>pack( CONV #( ${operand} ) ).`)).to.deep.equal([]);
      expect(check(`lcl=>val( q = CONV #( ${operand} ) ).`)).to.deep.equal([]);
    });
  }

  const positions = [
    "CALL METHOD lcl=>pack( CONV #( i ) ).",
    "CALL METHOD lcl=>pack EXPORTING q = CONV #( c3 ).",
    "lcl=>pack( EXPORTING q = CONV #( s ) ).",
    "i = lcl=>func( CONV #( c3 ) ) + 1.",
    "s = |{ lcl=>func( q = CONV #( x2 ) ) }|.",
    "IF lcl=>func( CONV #( lcl=>func( CONV #( s ) ) ) ) = 1. ENDIF.",
    "obj = NEW #( CONV #( i ) ).",
    "obj = NEW lcl( q = CONV #( c3 ) ).",
    "CREATE OBJECT obj EXPORTING q = CONV #( i ).",
    "lcl=>pack( COND #( WHEN i = 1 THEN CONV #( s ) ) ).",
  ];
  for (const code of positions) {
    it("fine, " + code, () => {
      expect(check(code)).to.deep.equal([]);
    });
  }

  for (const operand of ["mix", "dee", "utc", "en", "ref", "obj", "itab", "head[]", "hmix", "BIT-NOT x2", "bit-set( 1 )",
    "boolx( bool = i = 1 bit = 1 )", "nope"]) {
    it("error, " + operand, () => {
      expect(check(`lcl=>pack( CONV #( ${operand} ) ).`).length).to.equal(1);
    });
  }

  it("error, without CONV", () => {
    expect(check("lcl=>pack( i ).")).to.deep.equal(["Method parameter type not compatible"]);
    expect(check("lcl=>pack( c3 ).")).to.deep.equal(["Method parameter type not compatible"]);
  });

  const types: {[operand: string]: string} = {
    // a packed number keeps its type
    "p5": "5/2", "hpack": "5/2",
    "i": "8/0", "i8": "8/0", "1": "8/0", "c3": "8/0", "c15": "8/0", "n3": "8/0", "d": "8/0", "t": "8/0", "x2": "8/0", "xs": "8/0",
    "'1.5'": "8/0", "chl": "8/0", "<num>": "8/0", "<c>": "8/0", "head": "8/0",
    "f": "16/0", "d16": "16/0", "d34": "16/0", "c16": "16/0", "n16": "16/0", "s": "16/0", "c3 && c3": "16/0",
  };
  for (const operand of Object.keys(types)) {
    it("type of #, " + operand, () => {
      expect(inferred(`lcl=>pack( CONV #( ${operand} ) ).`)).to.equal(types[operand]);
    });
  }

});
