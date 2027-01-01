import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const TOP = `REPORT zfoobar.
TYPES: BEGIN OF ty_row, a TYPE i, b TYPE i, END OF ty_row.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
TYPES ty_sorted TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE i.
    METHODS n.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD n.
  ENDMETHOD.
ENDCLASS.
DATA a TYPE i.
DATA row TYPE ty_row.
DATA rows TYPE ty_rows.
DATA sorted TYPE ty_sorted.
DATA obj TYPE REF TO lcl.
DATA any_obj TYPE REF TO object.
DATA ref TYPE REF TO data.
DATA str TYPE string.
FIELD-SYMBOLS <fs> TYPE any.
`;

function parse(abap: string): Registry {
  const config = Config.getDefault(Version.v816).get();
  config.rules = {"check_syntax": true, "parser_error": true, "unknown_types": true};
  // everything that is not found is reported
  config.syntax.errorNamespace = ".";
  return new Registry(new Config(JSON.stringify(config)))
    .addFile(new MemoryFile("zfoobar.prog.abap", TOP + abap)).parse() as Registry;
}

function run(abap: string): string[] {
  return parse(abap).findIssues().map(i => i.getMessage());
}

/** the names and types of everything that is declared, and the references */
function scope(abap: string): string[] {
  const reg = parse(abap);
  const logic = new SyntaxLogic(reg, reg.getObject("PROG", "ZFOOBAR") as ABAPObject).run();
  const ret: string[] = [];
  const walk = (node: ISpaghettiScopeNode) => {
    const data = node.getData();
    for (const list of [data.vars, data.types]) {
      for (const name in list) {
        const type = list[name].getType();
        ret.push(name + " " + type.toText(0) + " " + type.getQualifiedName());
      }
    }
    for (const r of data.references) {
      ret.push(`${r.referenceType} ${r.position.getName()} ${r.resolved?.getName()} ${JSON.stringify(r.extra)}`);
    }
    node.getChildren().forEach(walk);
  };
  walk(logic.spaghetti.getTop());
  return ret;
}

describe("check_syntax, the escape character in front of a type name", () => {

  const valid = [
    "DATA z TYPE !i.",
    "DATA z TYPE !c LENGTH 3.",
    "DATA z(3) TYPE !c.",
    "DATA z TYPE !p LENGTH 5 DECIMALS 2.",
    "DATA z TYPE !string.",
    "DATA z TYPE !ty_row.",
    "DATA z TYPE !ty_row-a.",
    "DATA z TYPE !lcl=>ty.",
    "DATA z TYPE !obj->ty.",
    "DATA z TYPE !sy-index.",
    "DATA z TYPE REF TO !lcl.\nz->n( ).",
    "DATA z TYPE REF TO !ty_row.\na = z->a.",
    "DATA z TYPE REF TO !data.",
    "DATA z TYPE REF TO !object.",
    "DATA z TYPE LINE OF !ty_rows.",
    "DATA z TYPE RANGE OF !ty_row-a.",
    "DATA z TYPE STANDARD TABLE OF !ty_row WITH DEFAULT KEY.",
    "DATA z TYPE TABLE OF REF TO !lcl.",
    "DATA z TYPE !ty_row OCCURS 0 WITH HEADER LINE.",
    "DATA z TYPE !ty_rows WITH HEADER LINE.",
    "DATA z LIKE !row-a.",
    "DATA z LIKE LINE OF !rows.",
    "DATA z LIKE !sy-index.",
    "DATA: BEGIN OF z, a TYPE !i, b TYPE REF TO !lcl, END OF z.\nz-b->n( ).",
    "DATA BEGIN OF z.\nINCLUDE TYPE !ty_row AS q RENAMING WITH SUFFIX x.\nDATA END OF z.\na = z-ax.",
    "CONSTANTS z TYPE !i VALUE 1.",
    "TYPES z TYPE !ty_row.",
    "TYPES z TYPE HASHED TABLE OF !ty_row WITH UNIQUE KEY a.",
    "TYPES range TYPE i.\nDATA z TYPE !range.",
    "TYPES: BEGIN OF ENUM z BASE TYPE !char1, e1 VALUE IS INITIAL, END OF ENUM z.",
    "TYPES: BEGIN OF MESH z, x TYPE !ty_rows ASSOCIATION y TO x ON a = b, END OF MESH z.",
    "FIELD-SYMBOLS <z> TYPE !any.",
    "FIELD-SYMBOLS <z> TYPE !c.",
    "FIELD-SYMBOLS <z> TYPE !ty_rows.",
    "PARAMETERS z TYPE !i.",
    "PARAMETERS z TYPE !c LENGTH 3.",
    "CREATE DATA ref TYPE !ty_row.",
    "CREATE DATA ref TYPE REF TO !lcl.",
    "ASSIGN row TO <fs> CASTING TYPE !ty_row.",
    "row = VALUE !ty_row( a = 1 ).",
    "obj = NEW !lcl( ).",
    "ref = NEW !ty_row( a = 1 ).",
    "a = CONV !i( '1' ).",
    "a = CONV !lcl=>ty( '1' ).",
    "a = EXACT !i( '1' ).",
    "a = COND !i( WHEN a = 1 THEN 2 ).",
    "a = SWITCH !i( a WHEN 1 THEN 2 ).",
    "a = REDUCE !i( INIT x TYPE !i FOR w IN rows NEXT x = x + w-a ).",
    "row = CORRESPONDING !ty_row( row ).",
    "rows = FILTER !ty_rows( sorted USING KEY k WHERE b = 1 ).",
    "obj = CAST !lcl( any_obj ).",
    "any_obj = CAST !object( obj ).",
    "CAST !i( ref )->* = 1.",
    "DATA(z) = REF !i( a ).\nz->* = 1.",
    "PERFORM f USING 1.\nFORM f USING p TYPE !i.\nENDFORM.",
    "PERFORM f USING row.\nFORM f USING p TYPE !ty_row.\na = p-a.\nENDFORM.",
    "PERFORM f USING obj.\nFORM f USING p TYPE REF TO !lcl.\np->n( ).\nENDFORM.",
    "PERFORM f USING row.\nFORM f USING p TYPE LINE OF !ty_rows.\na = p-a.\nENDFORM.",
    "PERFORM f USING 'abc'.\nFORM f USING p TYPE !c.\nENDFORM.",
    "PERFORM f USING 1 CHANGING a.\nFORM f USING VALUE(p) TYPE !i CHANGING q TYPE !i.\nq = p.\nENDFORM.",
    "PERFORM f TABLES rows.\nFORM f TABLES p TYPE !ty_rows.\na = p-a.\nENDFORM.",
    "PERFORM f USING 1 2.\nFORM f USING type TYPE !i like TYPE !i.\nENDFORM.",
    "PERFORM f USING 1 2 3.\nFORM f USING p TYPE !i like structure.\nENDFORM.",
  ];
  for (const abap of valid) {
    it(abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([]);
      expect(scope(abap)).to.deep.equal(scope(abap.replace(/!/g, "")));
    });
  }

  describe("in a class", () => {
    const method = (parameter: string, call = "") => `CLASS foo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m ${parameter}.
ENDCLASS.
CLASS foo IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  ${call}`;
    for (const abap of [
      method("IMPORTING p TYPE !i DEFAULT 1", "foo=>m( )."),
      method("IMPORTING p TYPE !c", "foo=>m( 'abc' )."),
      method("IMPORTING p TYPE !n OPTIONAL", "foo=>m( '123' )."),
      method("IMPORTING p TYPE REF TO !lcl", "foo=>m( obj )."),
      method("RETURNING VALUE(r) TYPE !ty_row", "a = foo=>m( )-a."),
      method("RETURNING VALUE(r) TYPE REF TO !lcl", "foo=>m( )->n( )."),
      "CLASS foo DEFINITION INHERITING FROM !lcl.\nPUBLIC SECTION.\nTYPES t TYPE !ty.\nDATA d TYPE !foo=>t.\n"
        + "EVENTS e EXPORTING VALUE(p) TYPE !t.\nENDCLASS.",
    ]) {
      it(abap.replace(/\s+/g, " "), () => {
        expect(run(abap)).to.deep.equal([]);
        expect(scope(abap)).to.deep.equal(scope(abap.replace(/!/g, "")));
      });
    }
  });

  describe("the same findings as without", () => {
    for (const abap of [
      "DATA z TYPE !nope.",
      "DATA z TYPE !nope-a.",
      "DATA z TYPE !lcl=>nope.",
      "DATA z TYPE REF TO !nope.",
      "DATA z LIKE !nope.",
      "DATA z TYPE !any.",
      "DATA z TYPE !i LENGTH 4.",
      "DATA z TYPE !i DECIMALS 2.",
      "DATA z(7) TYPE !d.",
      "DATA z TYPE !c LENGTH 0.",
      "DATA BEGIN OF z.\nINCLUDE TYPE !i.\nDATA END OF z.",
      "DATA(z) = NEW !nope( ).",
      "DATA(z) = CAST !nope( any_obj ).",
      "a = - CONV !utclong( str ).",
      "CLASS foo DEFINITION.\nPUBLIC SECTION.\nTYPES t TYPE !c.\nENDCLASS.",
      "CLASS foo DEFINITION.\nPUBLIC SECTION.\nTYPES t TYPE !p.\nENDCLASS.",
      "CLASS foo DEFINITION ABSTRACT.\nPUBLIC SECTION.\nMETHODS m ABSTRACT RETURNING VALUE(r) TYPE !c.\nENDCLASS.",
      "PERFORM f USING 1 2 3.\nFORM f USING p TYPE !i.\nENDFORM.",
    ]) {
      it(abap.replace(/\n/g, " "), () => {
        const messages = run(abap);
        expect(messages.length).to.be.greaterThan(0);
        expect(messages).to.deep.equal(run(abap.replace(/!/g, "")));
      });
    }
  });

  describe("not possible behind a selector, twice, or in front of a keyword", () => {
    for (const abap of [
      "DATA z TYPE lcl=>!ty.",
      "DATA z TYPE ty_row-!a.",
      "DATA z TYPE obj->!ty.",
      "DATA z TYPE !!i.",
      "DATA z TYPE ! i.",
      "DATA z TYPE !standard TABLE OF i.",
      "DATA z TYPE !ref TO lcl.",
      "CREATE DATA ref TYPE lcl=>!ty.",
      "a = CONV lcl=>!ty( 1 ).",
    ]) {
      it(abap, () => {
        expect(run(abap).length).to.equal(1);
      });
    }
  });

  it("a FORM parameter that is named type", () => {
    const abap = "PERFORM f USING 1 2 3.\nFORM f USING p !type i.\nENDFORM.";
    expect(run(abap)).to.deep.equal([]);
  });

  it("the type of a constant in the file information", () => {
    const reg = parse("CLASS foo DEFINITION.\nPUBLIC SECTION.\nCONSTANTS c TYPE !i VALUE 1.\nENDCLASS.");
    const info = (reg.getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0].getInfo();
    const foo = info.listClassDefinitions().find(c => c.name === "foo");
    expect(foo?.constants.map(c => c.typeName)).to.deep.equal(["i"]);
  });

});
