import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import * as Basic from "../../../src/abap/types/basic";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const START = `REPORT zfoobar.
TYPES: BEGIN OF ty,
         x TYPE i,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
DATA glob TYPE i.
INTERFACE lif.
  DATA ia TYPE ty.
  CONSTANTS ic TYPE i VALUE 1.
ENDINTERFACE.
CLASS sup DEFINITION.
  PUBLIC SECTION.
    DATA inherited TYPE ty.
    CONSTANTS cinherited TYPE i VALUE 1.
  PROTECTED SECTION.
    DATA prot TYPE i.
ENDCLASS.
CLASS sup IMPLEMENTATION.
ENDCLASS.
`;

function cls(code: string, priv = ""): string {
  return START + `CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES al FOR lif~ia.
    TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
    CONSTANTS co TYPE i VALUE 1.
    CONSTANTS: BEGIN OF cs, f TYPE i VALUE 1, END OF cs.
    CLASS-DATA stat TYPE ty.
    DATA attr TYPE ty.
    DATA tab TYPE ty_tab.
    DATA next TYPE REF TO lcl.
    DATA: BEGIN OF s, oref TYPE REF TO lcl, END OF s.
    METHODS meth.
${code}
    DATA late TYPE i.
  PRIVATE SECTION.
    DATA priv TYPE i.
    CONSTANTS cpriv TYPE i VALUE 1.
${priv}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD meth.
  ENDMETHOD.
ENDCLASS.`;
}

function intf(code: string): string {
  return START + `INTERFACE lif2.
  INTERFACES lif.
  ALIASES al FOR lif~ia.
  DATA attr TYPE ty.
  CONSTANTS co TYPE i VALUE 1.
  DATA tab TYPE ty_tab.
  DATA next TYPE REF TO lif2.
${code}
  DATA late TYPE i.
ENDINTERFACE.`;
}

function parse(files: {[name: string]: string}) {
  const reg = new Registry(Config.getDefault());
  for (const name of Object.keys(files)) {
    reg.addFile(new MemoryFile(name, files[name]));
  }
  return reg.parse();
}

function issues(files: {[name: string]: string}): string[] {
  return parse(files).findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function program(code: string): string[] {
  return issues({"zfoobar.prog.abap": code});
}

function top(code: string): ISpaghettiScopeNode {
  const reg = parse({"zfoobar.prog.abap": code});
  const spaghetti = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti;
  return spaghetti.getTop().getFirstChild()!.getFirstChild()!;
}

describe("syntax, LIKE an attribute of the class or interface being defined", () => {

  const inClass: {like: string, type: any}[] = [
    {like: "lcl=>stat", type: Basic.StructureType},
    {like: "lcl=>stat-x", type: Basic.IntegerType},
    {like: "lcl=>attr", type: Basic.StructureType},
    {like: "lcl=>co", type: Basic.IntegerType},
    {like: "lcl=>cs", type: Basic.StructureType},
    {like: "lcl=>cs-f", type: Basic.IntegerType},
    {like: "lcl=>e1", type: Basic.EnumType},
    {like: "lcl=>tab", type: Basic.TableType},
    {like: "LINE OF lcl=>tab", type: Basic.StructureType},
    {like: "REF TO lcl=>stat", type: Basic.DataReference},
    {like: "STANDARD TABLE OF lcl=>stat WITH EMPTY KEY", type: Basic.TableType},
    {like: "RANGE OF lcl=>co", type: Basic.TableType},
    {like: "lcl=>next->attr", type: Basic.StructureType},
    {like: "next->stat", type: Basic.StructureType},
    {like: "next->attr-x", type: Basic.IntegerType},
    {like: "next->co", type: Basic.IntegerType},
    {like: "next->next->attr", type: Basic.StructureType},
    {like: "s-oref->attr", type: Basic.StructureType},
    {like: "lcl=>s-oref->attr-x", type: Basic.IntegerType},
    {like: "lcl=>inherited", type: Basic.StructureType},
    {like: "lcl=>cinherited", type: Basic.IntegerType},
    {like: "lcl=>prot", type: Basic.IntegerType},
    {like: "next->inherited-x", type: Basic.IntegerType},
    {like: "lcl=>lif~ia", type: Basic.StructureType},
    {like: "lcl=>lif~ic", type: Basic.IntegerType},
    {like: "next->lif~ia", type: Basic.StructureType},
    {like: "lcl=>al", type: Basic.StructureType},
    {like: "next->al-x", type: Basic.IntegerType},
  ];
  for (const {like, type} of inClass) {
    it("class, DATA foo LIKE " + like, () => {
      const code = cls(`    DATA foo LIKE ${like}.`);
      expect(program(code)).to.deep.equal([]);
      const found = top(code).findClassDefinition("lcl")!.getAttributes().findByName("foo");
      expect(found?.getType()).to.be.instanceof(type);
    });
  }

  const inInterface: {like: string, type: any}[] = [
    {like: "lif2=>attr", type: Basic.StructureType},
    {like: "lif2=>attr-x", type: Basic.IntegerType},
    {like: "lif2=>co", type: Basic.IntegerType},
    {like: "LINE OF lif2=>tab", type: Basic.StructureType},
    {like: "lif2=>lif~ia", type: Basic.StructureType},
    {like: "lif2=>lif~ic", type: Basic.IntegerType},
    {like: "lif2=>al", type: Basic.StructureType},
    {like: "next->attr", type: Basic.StructureType},
    {like: "next->co", type: Basic.IntegerType},
    {like: "next->al", type: Basic.StructureType},
    {like: "lif2=>next->attr-x", type: Basic.IntegerType},
  ];
  for (const {like, type} of inInterface) {
    it("interface, DATA foo LIKE " + like, () => {
      const code = intf(`  DATA foo LIKE ${like}.`);
      expect(program(code)).to.deep.equal([]);
      const found = top(code).findInterfaceDefinition("lif2")!.getAttributes().findByName("foo");
      expect(found?.getType()).to.be.instanceof(type);
    });
  }

  for (const code of [
    "CLASS-DATA foo LIKE lcl=>stat.",
    "TYPES foo LIKE lcl=>stat.",
    "TYPES foo LIKE LINE OF lcl=>tab.",
    "CONSTANTS foo LIKE lcl=>co VALUE lcl=>co.",
    "DATA: BEGIN OF foo, f LIKE lcl=>stat, g LIKE next->co, END OF foo.",
    "CLASS-DATA: BEGIN OF foo, f LIKE lcl=>stat, END OF foo.",
    "TYPES: BEGIN OF foo, f LIKE lcl=>stat, g LIKE next->attr-x, END OF foo.",
    "CONSTANTS: BEGIN OF foo, f LIKE lcl=>co VALUE 1, END OF foo.",
    "EVENTS foo EXPORTING VALUE(p) LIKE lcl=>stat.",
  ]) {
    it("class, " + code, () => {
      expect(program(cls(code))).to.deep.equal([]);
    });
  }

  it("private attributes, in the private section", () => {
    const priv = "DATA a LIKE lcl=>priv.\nDATA b LIKE next->priv.\nDATA c LIKE lcl=>cpriv.\nDATA d LIKE lcl=>late.";
    expect(program(cls("", priv))).to.deep.equal([]);
  });

  const errors: {like: string, name: string}[] = [
    {like: "lcl=>late", name: "late"},
    {like: "next->late", name: "late"},
    {like: "lcl=>priv", name: "priv"},
    {like: "lcl=>foo", name: "foo"},
    {like: "next->foo", name: "foo"},
    {like: "lcl=>nope", name: "nope"},
    {like: "lcl=>meth", name: "meth"},
    {like: "lcl=>glob", name: "glob"},
    {like: "lcl=>en", name: "en"},
  ];
  for (const {like, name} of errors) {
    it("not possible, class, DATA foo LIKE " + like, () => {
      expect(program(cls(`    DATA foo LIKE ${like}.`))).to.deep.equal([`Attribute or constant "${name}" not found in "lcl"`]);
    });
  }

  for (const {like, name} of [
    {like: "lif2=>late", name: "late"},
    {like: "next->late", name: "late"},
    {like: "lif2=>foo", name: "foo"},
    {like: "lif2=>nope", name: "nope"},
  ]) {
    it("not possible, interface, DATA foo LIKE " + like, () => {
      expect(program(intf(`  DATA foo LIKE ${like}.`))).to.deep.equal([`Attribute or constant "${name}" not found in "lif2"`]);
    });
  }

  it("global class and interface", () => {
    expect(issues({
      "zcl_foo.clas.abap": `CLASS zcl_foo DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-DATA stat TYPE i.
    DATA next TYPE REF TO zcl_foo.
    DATA a LIKE zcl_foo=>stat.
    DATA b LIKE next->stat.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`,
      "zif_foo.intf.abap": `INTERFACE zif_foo PUBLIC.
  DATA attr TYPE i.
  DATA next TYPE REF TO zif_foo.
  DATA a LIKE zif_foo=>attr.
  DATA b LIKE next->attr.
ENDINTERFACE.`,
    })).to.deep.equal([]);
  });

  it("static attributes stay in front of the instance attributes", () => {
    const code = cls("    DATA i1 TYPE i.\n    CLASS-DATA s1 TYPE i.\n    DATA i2 TYPE i.\n    CLASS-DATA s2 TYPE i.");
    const attributes = top(code).findClassDefinition("lcl")!.getAttributes();
    const all = attributes.getAll().map(a => a.getName());
    expect(all).to.deep.equal([...attributes.getStatic(), ...attributes.getInstance()].map(a => a.getName()));
    expect(all.slice(0, 3)).to.deep.equal(["stat", "s1", "s2"]);
  });

  it("references", () => {
    const code = cls("    DATA foo LIKE lcl=>stat.");
    const row = code.split("\n").findIndex(l => l.includes("DATA foo")) + 1;
    const found: string[] = [];
    const collect = (n: ISpaghettiScopeNode) => {
      for (const r of n.getData().references) {
        if (r.position.getStart().getRow() === row) {
          found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()}`);
        }
      }
      n.getChildren().forEach(collect);
    };
    collect(top(code));
    expect(found).to.deep.equal(["Object lcl -> lcl", "Type stat -> stat"]);
  });

});
