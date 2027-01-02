import {expect} from "chai";
import {Config} from "../../../src/config";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const abap = (code: string, inside = "") => `REPORT zfoo.
INTERFACE lif.
  CONSTANTS ico TYPE i VALUE 5.
ENDINTERFACE.
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    CONSTANTS sco TYPE i VALUE 6.
  PROTECTED SECTION.
    CONSTANTS spr TYPE i VALUE 6.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES ali FOR lif~ico.
    TYPES: BEGIN OF ty, oref TYPE REF TO lcl, iref TYPE REF TO lif, num TYPE i, END OF ty.
    TYPES tt TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
    TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
    DATA attr TYPE i.
    CLASS-DATA stat TYPE i.
    CLASS-DATA oref2 TYPE REF TO lcl.
    CONSTANTS con TYPE i VALUE 71.
    CONSTANTS: BEGIN OF cs, comp TYPE i VALUE 3, END OF cs.
    CLASS-METHODS m RETURNING VALUE(r) TYPE ty.
    METHODS im RETURNING VALUE(r) TYPE ty.
    CLASS-METHODS run.
  PROTECTED SECTION.
    DATA prot TYPE i.
    CONSTANTS pro TYPE i VALUE 1.
  PRIVATE SECTION.
    CONSTANTS pri TYPE i VALUE 1.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    r-oref = NEW #( ).
  ENDMETHOD.
  METHOD im.
    r-oref = me.
  ENDMETHOD.
  METHOD run.
    DATA int TYPE i.
    DATA itab TYPE tt.
    DATA row TYPE ty.
    ${inside}
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA int TYPE i.
  DATA str TYPE string.
  DATA enum TYPE lcl=>en.
  DATA ref TYPE REF TO lcl.
  DATA itab TYPE lcl=>tt.
  DATA row TYPE lcl=>ty.
  ${code}`;

function parse(code: string, inside?: string) {
  const config = Config.getDefault().get();
  config.syntax.errorNamespace = ".";
  config.rules = {"check_syntax": true, "parser_error": true};
  const file = new MemoryFile("zfoo.prog.abap", abap(code, inside));
  return new Registry(new Config(JSON.stringify(config))).addFile(file).parse();
}

const issues = (code: string, inside?: string) => parse(code, inside).findIssues().map(i => i.getMessage());

const notFound = (name: string) => `Attribute or constant "${name}" not found in "lcl"`;
const notVisible = (name: string, section: string) => `Attribute "${name}" is ${section} and cannot be accessed`;

describe("syntax, a constant behind a reference that is a component", () => {
  const sources = ["lcl=>m( )-oref", "ref->im( )-oref", "lcl=>m( )-oref->oref2"];

  for (const source of sources) {
    for (const name of ["con", "attr", "stat", "sco", "lif~ico", "ali", "cs-comp"]) {
      it(`ok, ${source}->${name}`, () => {
        expect(issues(`int = ${source}->${name}.`)).to.deep.equal([]);
      });

      it(`${source}->${name} is a number, not void`, () => {
        expect(issues(`itab = ${source}->${name}.`)).to.deep.equal(["Incompatible types"]);
      });
    }

    it(`ok, ${source}->e1, an enumerated constant`, () => {
      expect(issues(`enum = ${source}->e1.`)).to.deep.equal([]);
    });

    for (const {name, message} of [
      {name: "nope", message: notFound("nope")},
      {name: "ty", message: notFound("ty")},
      {name: "im", message: notFound("im")},
      {name: "pri", message: notVisible("pri", "private")},
      {name: "pro", message: notVisible("pro", "protected")},
      {name: "spr", message: notVisible("spr", "protected")},
      {name: "prot", message: notVisible("prot", "protected")},
    ]) {
      it(`error, ${source}->${name}`, () => {
        expect(issues(`int = ${source}->${name}.`)).to.deep.equal([message]);
      });
    }

    it(`error, ${source}->con-x, the constant has no components`, () => {
      const found = issues(`int = ${source}->con-x.`);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain("not a structure");
    });
  }

  for (const code of [
    "int = lcl=>m( )-iref->ico.",
    "IF lcl=>m( )-oref->con = 1. ENDIF.",
    "int = abs( lcl=>m( )-oref->con ).",
    "str = |{ lcl=>m( )-oref->con }|.",
    "DATA(res) = lcl=>m( )-oref->con. int = res.",
  ]) {
    it("ok, " + code, () => {
      expect(issues(code)).to.deep.equal([]);
    });
  }

  for (const statement of [
    "SORT itab BY oref->$.",
    "LOOP AT itab INTO row WHERE oref->$ = 1. ENDLOOP.",
    "DELETE itab WHERE oref->$ = 1.",
    "READ TABLE itab INTO row WITH KEY oref->$ = 1.",
    "row = itab[ oref->$ = 1 ].",
  ]) {
    const code = (name: string) => statement.replace("$", name);

    for (const name of ["con", "attr"]) {
      it("ok, " + code(name), () => {
        expect(issues(code(name))).to.deep.equal([]);
      });
    }

    it("ok inside of the class, " + code("pro"), () => {
      expect(issues("", code("pro") + "\n" + code("prot") + "\n" + code("pri"))).to.deep.equal([]);
    });

    for (const {name, message} of [
      {name: "nope", message: notFound("nope")},
      {name: "pro", message: notVisible("pro", "protected")},
      {name: "prot", message: notVisible("prot", "protected")},
    ]) {
      it("error, " + code(name), () => {
        expect(issues(code(name))).to.deep.equal([message]);
      });
    }
  }

  it("ok inside of the class, protected and private behind a method call", () => {
    expect(issues("", "int = m( )-oref->pri + m( )-oref->pro + m( )-oref->spr + m( )-oref->prot.")).to.deep.equal([]);
  });

  it("the constant is read, not written", () => {
    const reg = parse("int = lcl=>m( )-oref->con.");
    const found: string[] = [];
    const traverse = (node: ISpaghettiScopeNode) => {
      found.push(...node.getData().references.filter(r => r.position.getName() === "con").map(r => r.referenceType));
      node.getChildren().forEach(traverse);
    };
    traverse(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());
    expect(found).to.deep.equal([ReferenceType.DataReadReference]);
  });
});
