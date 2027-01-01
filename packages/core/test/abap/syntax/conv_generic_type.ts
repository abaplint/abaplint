import {expect} from "chai";
import {MemoryFile, Registry, SyntaxLogic} from "../../../src";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {IReference, ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {CharacterType, HexType, IntegerType, NumericType, PackedType, StructureType} from "../../../src/abap/types/basic";
import {ABAPObject} from "../../../src/objects/_abap_object";

const GENERIC: {[method: string]: string} = {
  genc: "c", genn: "n", genx: "x", clike: "clike", csequence: "csequence", xsequence: "xsequence", numeric: "numeric",
  decfloat: "decfloat", simple: "simple", any: "any", data: "data", pack: "p", tab: "ANY TABLE",
};
const METHODS = Object.keys(GENERIC);

const DECLARATIONS = `REPORT zfoo.
TYPES: BEGIN OF chl, a TYPE c LENGTH 3, b TYPE d, END OF chl.
TYPES: BEGIN OF mix, a TYPE c LENGTH 3, b TYPE i, END OF mix.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES: p5 TYPE p LENGTH 5 DECIMALS 2, c3 TYPE c LENGTH 3.
CLASS cx_root DEFINITION ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_static_check DEFINITION ABSTRACT INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.
CLASS lcx DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING q TYPE numeric.
ENDCLASS.
CLASS lcx IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-EVENTS ev EXPORTING VALUE(q) TYPE c.
${METHODS.map(m => `    CLASS-METHODS ${m} IMPORTING q TYPE ${GENERIC[m]}.`).join("\n")}
    CLASS-METHODS val IMPORTING VALUE(q) TYPE c.
    CLASS-METHODS func IMPORTING q TYPE clike RETURNING VALUE(r) TYPE c3.
    CLASS-METHODS fire.
    METHODS constructor IMPORTING q TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
${METHODS.map(m => `  METHOD ${m}.\n  ENDMETHOD.`).join("\n")}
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

DATA: i TYPE i, i8 TYPE int8, i1 TYPE zint1, i2 TYPE zint2, f TYPE f, zf TYPE zfltp, d16 TYPE decfloat16, d34 TYPE decfloat34.
DATA: p5 TYPE p5, p8 TYPE p LENGTH 8, p1 TYPE p LENGTH 1, p16 TYPE p LENGTH 16 DECIMALS 3.
DATA: c3 TYPE c3, c4 TYPE c LENGTH 4, c16 TYPE c LENGTH 16, n3 TYPE n LENGTH 3, d TYPE d, t TYPE t, s TYPE string.
DATA: x2 TYPE x LENGTH 2, x5 TYPE x LENGTH 5, xs TYPE xstring, utc TYPE utclong, en TYPE en.
DATA: chl TYPE chl, mix TYPE mix, ref TYPE REF TO i, obj TYPE REF TO lcl.
DATA itab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF i WITH HEADER LINE.
FIELD-SYMBOLS: <num> TYPE numeric, <c> TYPE c, <x> TYPE x, <any> TYPE any.

START-OF-SELECTION.
`;

function dataElement(name: string, type: string): MemoryFile {
  return new MemoryFile(name + ".dtel.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name.toUpperCase()}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>test</DDTEXT>
    <DATATYPE>${type}</DATATYPE>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`);
}

function registry(code: string) {
  const reg = new Registry().addFiles([
    new MemoryFile("zfoo.prog.abap", DECLARATIONS + code),
    dataElement("zint1", "INT1"),
    dataElement("zint2", "INT2"),
    dataElement("zfltp", "FLTP"),
  ]).parse();
  const parser = reg.findIssues().filter(f => f.getKey() === "parser_error");
  expect(parser.map(f => f.getMessage()), code).to.deep.equal([]);
  return reg;
}

function check(code: string): string[] {
  return registry(code).findIssues().filter(f => f.getKey() === "check_syntax").map(f => f.getMessage());
}

/** the type the first # in the statement stands for */
function inferred(code: string): string {
  const reg = registry(code);
  const references: IReference[] = [];
  const visit = (node: ReturnType<ReturnType<SyntaxLogic["run"]>["spaghetti"]["getTop"]>): void => {
    references.push(...node.getData().references);
    node.getChildren().forEach(visit);
  };
  const program = Array.from(reg.getObjectsByType("PROG"))[0] as ABAPObject;
  visit(new SyntaxLogic(reg, program).run().spaghetti.getTop());

  const row = DECLARATIONS.split("\n").length;
  const column = code.indexOf("#") + 1;
  const found = references.filter(r => r.referenceType === ReferenceType.InferredType
    && r.position.getStart().getRow() === row
    && r.position.getStart().getCol() === column);
  expect(found.length, code).to.equal(1);
  const type = (found[0].resolved as TypedIdentifier).getType();
  if (type instanceof CharacterType) {
    return "c" + type.getLength();
  } else if (type instanceof NumericType) {
    return "n" + type.getLength();
  } else if (type instanceof HexType) {
    return "x" + type.getLength();
  } else if (type instanceof PackedType) {
    return `p${type.getLength()}/${type.getDecimals()}`;
  } else if (type instanceof IntegerType) {
    return "int" + type.getBytes();
  } else if (type instanceof StructureType) {
    return "struct";
  }
  return type.constructor.name.replace(/Type$/, "").toLowerCase();
}

describe("syntax, CONV #( ) for a parameter of a generic type, the type of #", () => {

  const types: {[method: string]: {[operand: string]: string}} = {
    // the operand keeps its type if it matches the generic type, otherwise string
    clike: {
      "c3": "c3", "'ab'": "c2", "'a''b'": "c3", "n3": "n3", "d": "date", "t": "time", "s": "string", "chl": "struct", "chl-b": "date",
      "mix-a": "c3", "sy-datum": "date", "c4+1(2)": "c2", "c4+1": "c3", "c4+i(1)": "c1", "d(4)": "n4", "chl+0(2)": "c2", "mix+0(3)": "c3",
      "lcl=>func( 'a' )": "c3", "CONV c3( s )": "c3", "COND c3( WHEN i = 1 THEN 'a' )": "c3",
      "i": "string", "p5": "string", "f": "string", "x2": "string", "xs": "string", "utc": "string", "en": "string", "`a`": "string",
      "c3 && c3": "string", "|a|": "string", "i + 1": "string", "x2 BIT-AND x2": "string", "xsdbool( i = 1 )": "string",
      "to_upper( c3 )": "string", "strlen( s )": "string",
      // the type of the operand does not count as known
      "<c>": "string", "<any>": "string", "c4(i)": "string", "c4+i": "string", "'abc'(001)": "string", "LET z = i IN c3": "string",
      "CONV #( c3 )": "string", "COND #( WHEN i = 1 THEN c3 )": "string", "VALUE #( )": "string", "EXACT #( c3 )": "string",
    },
    csequence: {
      "c3": "c3", "'ab'": "c2", "s": "string", "lcl=>func( 'a' )": "c3", "chl+0(2)": "c2",
      "n3": "string", "d": "string", "t": "string", "chl": "string", "d(4)": "string", "i": "string", "x2": "string", "<c>": "string",
    },
    xsequence: {
      "x2": "x2", "xs": "xstring", "x5+1(2)": "x2",
      "c3": "xstring", "i": "xstring", "s": "xstring", "<x>": "xstring", "x2 BIT-AND x2": "xstring", "BIT-NOT x2": "xstring",
    },
    numeric: {
      "i": "int4", "i8": "integer8", "i1": "int1", "i2": "int2", "p5": "p5/2", "f": "float", "d16": "decfloat16", "d34": "decfloat34",
      "1": "int4", "-5": "int4", "3000000000": "p8/0", "head": "int4", "itab[ 1 ]": "int4", "ref->*": "int4", "mix-b": "int4",
      "CONV i( s )": "int4",
      "c3": "decfloat34", "'1'": "decfloat34", "n3": "decfloat34", "d": "decfloat34", "s": "decfloat34", "x2": "decfloat34",
      "chl": "decfloat34", "<num>": "decfloat34", "i + 1": "decfloat34", "- i": "decfloat34", "abs( p5 )": "decfloat34",
      "strlen( s )": "decfloat34", "LET z = i IN z": "decfloat34", "CONV #( i )": "decfloat34",
    },
    decfloat: {"d16": "decfloat16", "d34": "decfloat34", "i": "decfloat34", "f": "decfloat34", "p5": "decfloat34", "c3": "decfloat34"},
    // the length of the operand or its predefined output length
    genc: {
      "c3": "c3", "'1.5'": "c3", "n3": "c3", "d": "c8", "t": "c6", "i": "c11", "i1": "c3", "i2": "c6", "i8": "c20", "1": "c11",
      "p5": "c11", "p8": "c16", "p1": "c2", "p16": "c33", "3000000000": "c16", "f": "c24", "zf": "c22", "d16": "c24", "d34": "c46",
      "x2": "c4", "x5": "c10", "utc": "c30", "head": "c11", "itab[ 1 ]": "c11", "chl+0(2)": "c2", "d(4)": "c4",
    },
    genn: {
      "n3": "n3", "c3": "n3", "d": "n8", "t": "n6", "i": "n10", "i1": "n3", "i2": "n5", "i8": "n19", "p8": "n15", "p1": "n1",
      "x2": "n10", "x5": "n10", "lcl=>func( 'a' )": "n3",
    },
    genx: {
      "x2": "x2", "c3": "x2", "c4": "x2", "'1'": "x1", "n3": "x4", "d": "x4", "t": "x4", "i": "x4", "i8": "x4", "p5": "x4", "f": "x4",
      "d16": "x4", "d34": "x4",
    },
    simple: {
      "i": "int4", "c3": "c3", "n3": "n3", "d": "date", "s": "string", "x2": "x2", "xs": "xstring", "utc": "utclong", "chl": "struct",
      "head": "int4", "x2 BIT-AND x2": "xstring", "xsdbool( i = 1 )": "string", "c3 && c3": "string",
    },
    any: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table", "head": "int4", "bit-set( 1 )": "xstring"},
    data: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table"},
    tab: {"itab": "table"},
    // the type of a calculation and of a numeric function does not count as known
    pack: {
      "p5": "p5/2", "f": "p16/0", "c16": "p16/0", "f + 1": "p8/0", "d16 + 1": "p8/0", "p5 * i": "p8/0", "- p5": "p8/0",
      "abs( p5 )": "p8/0", "floor( d34 )": "p8/0", "LET z = f IN z": "p8/0", "chl": "p8/0", "to_upper( s )": "p16/0",
    },
  };
  for (const method of Object.keys(types)) {
    for (const operand of Object.keys(types[method])) {
      it(`TYPE ${GENERIC[method]}, ${operand}`, () => {
        const code = `lcl=>${method}( CONV #( ${operand} ) ).`;
        expect(check(code)).to.deep.equal([]);
        expect(inferred(code)).to.equal(types[method][operand]);
      });
    }
  }

  const positions: {[code: string]: string} = {
    "lcl=>val( CONV #( i ) ).": "c11",
    "lcl=>genc( q = CONV #( i ) ).": "c11",
    "CALL METHOD lcl=>clike( CONV #( c4 ) ).": "c4",
    "CALL METHOD lcl=>numeric EXPORTING q = CONV #( p5 ).": "p5/2",
    "s = lcl=>func( CONV #( n3 ) ).": "n3",
    "s = |{ lcl=>func( q = CONV #( i ) ) }|.": "string",
    "obj = NEW lcl( CONV #( i ) ).": "c11",
    "CREATE OBJECT obj EXPORTING q = CONV #( t ).": "c6",
    "RAISE EXCEPTION NEW lcx( CONV #( i ) ).": "int4",
    "RAISE EXCEPTION TYPE lcx EXPORTING q = CONV #( c3 ).": "decfloat34",
  };
  for (const code of Object.keys(positions)) {
    it("position, " + code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferred(code)).to.equal(positions[code]);
    });
  }

  for (const code of [
    "lcl=>clike( CONV #( itab ) ).",
    "lcl=>xsequence( CONV #( mix ) ).",
    "lcl=>genc( CONV #( nope ) ).",
    "lcl=>pack( c3 ).",
  ]) {
    it("error, " + code, () => {
      expect(check(code).length).to.equal(1);
    });
  }

});
