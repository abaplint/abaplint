import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import * as Basic from "../../../src/abap/types/basic";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const DEFINITIONS = `REPORT zfoobar.
TYPES: BEGIN OF ty,
         x TYPE i,
         c TYPE c LENGTH 10,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE ty.
    DATA tab TYPE ty_tab.
    DATA next TYPE REF TO lcl.
    DATA dref TYPE REF TO ty.
    CLASS-DATA stat TYPE ty.
    CONSTANTS const TYPE i VALUE 2.
    METHODS meth.
  PRIVATE SECTION.
    DATA priv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD meth.
  ENDMETHOD.
ENDCLASS.
DATA: BEGIN OF gs,
        dref TYPE REF TO ty,
        iref TYPE REF TO i,
        tref TYPE REF TO ty_tab,
        gref TYPE REF TO data,
        oref TYPE REF TO lcl,
        f    TYPE i,
        tab  TYPE ty_tab,
        BEGIN OF sub,
          dref TYPE REF TO ty,
          oref TYPE REF TO lcl,
        END OF sub,
      END OF gs.
DATA plain LIKE STANDARD TABLE OF gs WITH EMPTY KEY.
DATA head LIKE STANDARD TABLE OF gs WITH HEADER LINE.
DATA ref LIKE REF TO gs.
FIELD-SYMBOLS <gs> LIKE gs.
`;

function parse(code: string) {
  return new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", DEFINITIONS + code)).parse();
}

function issues(code: string): string[] {
  return parse(code).findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function program(code: string): ISpaghettiScopeNode {
  const reg = parse(code);
  const top = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti.getTop();
  return top.getFirstChild()!.getFirstChild()!;
}

describe("syntax, LIKE with a reference variable in a component", () => {

  const types: {like: string, type: any}[] = [
    {like: "gs-dref->*", type: Basic.StructureType},
    {like: "gs-dref->x", type: Basic.IntegerType},
    {like: "gs-dref->*-x", type: Basic.IntegerType},
    {like: "gs-dref->c", type: Basic.CharacterType},
    {like: "gs-iref->*", type: Basic.IntegerType},
    {like: "gs-tref->*", type: Basic.TableType},
    {like: "gs-tref->*[]", type: Basic.TableType},
    {like: "gs-oref->attr", type: Basic.StructureType},
    {like: "gs-oref->attr-x", type: Basic.IntegerType},
    {like: "gs-oref->tab", type: Basic.TableType},
    {like: "gs-oref->stat", type: Basic.StructureType},
    {like: "gs-oref->const", type: Basic.IntegerType},
    {like: "gs-oref->next->attr-x", type: Basic.IntegerType},
    {like: "gs-oref->dref->*", type: Basic.StructureType},
    {like: "gs-sub-dref->*", type: Basic.StructureType},
    {like: "gs-sub-oref->attr-x", type: Basic.IntegerType},
    {like: "head-dref->*", type: Basic.StructureType},
    {like: "<gs>-dref->*", type: Basic.StructureType},
    {like: "ref->dref->*", type: Basic.StructureType},
    {like: "LINE OF gs-tref->*", type: Basic.StructureType},
    {like: "LINE OF gs-oref->tab", type: Basic.StructureType},
    {like: "REF TO gs-dref->*", type: Basic.DataReference},
    {like: "TABLE OF gs-dref->*", type: Basic.TableType},
    {like: "TABLE OF gs-oref->attr WITH EMPTY KEY", type: Basic.TableType},
    {like: "RANGE OF gs-dref->x", type: Basic.TableType},
    {like: "gs-dref->* OCCURS 0", type: Basic.TableType},
  ];
  for (const {like, type} of types) {
    it("DATA foo LIKE " + like, () => {
      const code = `DATA foo LIKE ${like}.`;
      expect(issues(code)).to.deep.equal([]);
      expect(program(code).findVariable("foo")?.getType()).to.be.instanceof(type);
    });
  }

  for (const code of [
    "TYPES foo LIKE gs-dref->*.",
    "TYPES foo LIKE LINE OF gs-oref->tab.",
    "CONSTANTS foo LIKE gs-dref->x VALUE 2.",
    "FIELD-SYMBOLS <foo> LIKE gs-oref->attr.",
    "DATA: BEGIN OF foo,\n a LIKE gs-dref->*,\n b LIKE gs-oref->attr-x,\n END OF foo.\nfoo-a-x = foo-b.",
    "FORM foo USING p LIKE gs-dref->*.\n STATICS s LIKE gs-oref->attr.\n s-x = p-x.\nENDFORM.",
    "RANGES foo FOR gs-dref->x.",
    "SELECT-OPTIONS foo FOR gs-oref->attr-x.",
    `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    DATA foo LIKE gs-dref->*.
    METHODS bar IMPORTING p LIKE gs-oref->attr.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD bar.
    DATA local LIKE gs-dref->x.
    local = p-x + foo-x.
  ENDMETHOD.
ENDCLASS.`,
  ]) {
    it(code.split("\n").slice(0, 2).join(" "), () => {
      expect(issues(code)).to.deep.equal([]);
    });
  }

  const errors: {like: string, message: string}[] = [
    {like: "gs-dref->nope", message: `Component "nope" not found in data reference structure`},
    {like: "gs-dref->*-nope", message: `Component "nope" not found in structure`},
    {like: "gs-nope->x", message: `Component "nope" not found in structure`},
    {like: "gs-oref->nope", message: `Attribute or constant "nope" not found in "lcl"`},
    {like: "gs-oref->meth", message: `Attribute or constant "meth" not found in "lcl"`},
    {like: "gs-oref->priv", message: `Attribute "priv" is private and cannot be accessed`},
    {like: "gs-oref->*", message: "Not a data reference, cannot be dereferenced"},
    {like: "gs-f->*", message: "Not a data reference, cannot be dereferenced"},
    {like: "gs-f->x", message: "Not an object reference, field chain"},
    {like: "gs-iref->x", message: "Data reference not structured"},
    {like: "gs-gref->*", message: "DATA definition cannot be generic, foo"},
    {like: "plain-dref->*", message: "Table without header, cannot access fields, plain"},
    {like: "plain[ 1 ]-dref->*", message: "field not part of structure"},
    {like: "gs-oref->tab[ 1 ]", message: "field not part of structure"},
    {like: "gs-dref->(1)", message: "field not part of structure"},
  ];
  for (const {like, message} of errors) {
    it("not possible, DATA foo LIKE " + like, () => {
      const found = issues(`DATA foo LIKE ${like}.`);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(message);
    });
  }

  it("references", () => {
    const code = "DATA foo LIKE gs-oref->attr.";
    const row = (DEFINITIONS + code).split("\n").length;
    const found = program(code).getData().references
      .filter(r => r.position.getStart().getRow() === row)
      .map(r => `${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()}`);
    expect(found).to.deep.equal(["Type gs -> gs", "Type attr -> attr"]);
  });

});
