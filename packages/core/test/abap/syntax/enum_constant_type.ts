import {expect} from "chai";
import * as Basic from "../../../src/abap/types/basic";
import {EnumType} from "../../../src/abap/types/basic/enum_type";
import {Registry} from "../../../src/registry";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES ty_base TYPE c LENGTH 2.
TYPES: BEGIN OF ENUM bn BASE TYPE ty_base, b1 VALUE IS INITIAL, b2 VALUE 'A', END OF ENUM bn.
TYPES: BEGIN OF ENUM sn STRUCTURE es, x1, x2, END OF ENUM sn STRUCTURE es.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ENUM cn, c1, c2, END OF ENUM cn.
    TYPES: BEGIN OF ENUM tn STRUCTURE cs, y1, y2, END OF ENUM tn STRUCTURE cs.
    CLASS-METHODS m IMPORTING p TYPE cn DEFAULT c1.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    DATA(l) = c2.
    l = p.
  ENDMETHOD.
ENDCLASS.
INTERFACE lif.
  TYPES: BEGIN OF ENUM fn, f1, f2, END OF ENUM fn.
ENDINTERFACE.
TYPES: BEGIN OF ty_row, f TYPE en, g TYPE i, END OF ty_row.
DATA e TYPE en.
DATA k TYPE i.
DATA c TYPE c LENGTH 30.
DATA r TYPE string.
DATA row TYPE ty_row.
DATA et TYPE STANDARD TABLE OF en WITH DEFAULT KEY.
DATA rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA ref TYPE REF TO en.
FIELD-SYMBOLS <e> TYPE en.

START-OF-SELECTION.
`;

function findVariable(abap: string, name: string): TypedIdentifier | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, "REPORT zfoobar.\n" + declarations + abap)).parse();
  const obj = reg.getFirstObject()! as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name);
}

describe("syntax.ts, enumerated constants have the enumerated type", () => {

  const inline: {source: string, type: string}[] = [
    {source: `e1`, type: "en"},
    {source: `b2`, type: "bn"},
    {source: `es-x1`, type: "sn"},
    {source: `lcl=>c1`, type: "lcl=>cn"},
    {source: `lcl=>cs-y2`, type: "lcl=>tn"},
    {source: `lif=>f1`, type: "lif=>fn"},
    {source: `COND #( WHEN k = 1 THEN e1 ELSE e2 )`, type: "en"},
    {source: `SWITCH #( k WHEN 1 THEN es-x1 ELSE es-x2 )`, type: "sn"},
  ];

  for (const {source, type} of inline) {
    it(`DATA(z) = ${source}`, () => {
      const found = findVariable(`DATA(z) = ${source}.`, "z")?.getType();
      expect(found).to.be.instanceof(EnumType);
      expect(found?.toABAP()).to.equal(type);
    });
  }

  it("the constant itself, and the components of the enumerated structure", () => {
    expect(findVariable("", "e1")?.getType()).to.be.instanceof(EnumType);
    const structure = findVariable("", "es")?.getType();
    expect(structure).to.be.instanceof(Basic.StructureType);
    for (const component of (structure as Basic.StructureType).getComponents()) {
      expect(component.type).to.be.instanceof(EnumType);
    }
  });

  const valid = [
    `e = e1.`,
    `DATA(z) = e1.\ne = z.`,
    `DATA(z) = es.\nDATA q TYPE sn.\nq = z-x2.`,
    `DATA z LIKE e1.\ne = z.`,
    `c = e1.`,
    `r = |{ e1 }|.`,
    `r = |{ e1 WIDTH = 5 }|.`,
    `r = e1 && es-x2.`,
    `r = CONV string( e1 ).`,
    `k = CONV i( e1 ).`,
    `WRITE / es-x1.`,
    `CASE e.\n  WHEN e1 OR e2.\nENDCASE.`,
    `IF e BETWEEN e1 AND e2 OR e1 < e2 OR e1 IS INITIAL.\nENDIF.`,
    `e = SWITCH #( k WHEN 1 THEN e1 ELSE e2 ).`,
    `et = VALUE #( ( e1 ) ( e2 ) ).`,
    `et = VALUE #( FOR w = 1 WHILE w < 3 ( e1 ) ).`,
    `row = VALUE #( f = e1 g = 1 ).`,
    `rows = VALUE #( ( f = e1 g = 1 ) ).`,
    `APPEND e1 TO et.`,
    `INSERT e1 INTO TABLE et.`,
    `READ TABLE et WITH KEY table_line = e1 TRANSPORTING NO FIELDS.`,
    `READ TABLE rows WITH KEY f = e1 TRANSPORTING NO FIELDS.`,
    `LOOP AT rows INTO row WHERE f = e1.\nENDLOOP.`,
    `DELETE et WHERE table_line = e1.`,
    `ASSIGN e1 TO <e>.`,
    `GET REFERENCE OF e1 INTO ref.`,
    `ref = REF #( e1 ).`,
    `lcl=>m( lcl=>c2 ).`,
  ];

  for (const abap of valid) {
    it("ok: " + abap.replace(/\n/g, " "), () => {
      expect(runProgram(declarations + abap).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

});
