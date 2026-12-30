import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import * as Basic from "../../../src/abap/types/basic";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const START = `REPORT zfoobar.
TYPES: BEGIN OF ty,
         x TYPE i,
       END OF ty.
`;

function parse(code: string) {
  return new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", START + code)).parse();
}

function issues(code: string): string[] {
  return parse(code).findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function top(code: string): ISpaghettiScopeNode {
  const reg = parse(code);
  const spaghetti = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti;
  return spaghetti.getTop().getFirstChild()!.getFirstChild()!;
}

function component(type: AbstractType | undefined, path: string): AbstractType | undefined {
  for (const name of path.split("-")) {
    expect(type).to.be.instanceof(Basic.StructureType);
    type = (type as Basic.StructureType).getComponentByName(name);
  }
  return type;
}

function cls(code: string): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA ref TYPE REF TO lcl.
${code}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
}

function form(code: string): string {
  return `FORM foo.\n${code}\nENDFORM.`;
}

describe("syntax, LIKE and TYPE with a component of the structure being declared", () => {

  const data: {code: string, path: string, type: any}[] = [
    {code: "f TYPE i, g LIKE zs-f", path: "g", type: Basic.IntegerType},
    {code: "f TYPE ty, g LIKE zs-f", path: "g", type: Basic.StructureType},
    {code: "f TYPE ty, g LIKE zs-f-x", path: "g", type: Basic.IntegerType},
    {code: "f TYPE i, g LIKE REF TO zs-f", path: "g", type: Basic.DataReference},
    {code: "f TYPE i, g LIKE STANDARD TABLE OF zs-f WITH EMPTY KEY", path: "g", type: Basic.TableType},
    {code: "f TYPE i, g LIKE RANGE OF zs-f", path: "g", type: Basic.TableType},
    {code: "t TYPE STANDARD TABLE OF ty WITH EMPTY KEY, g LIKE LINE OF zs-t", path: "g", type: Basic.StructureType},
    {code: "f TYPE i, g LIKE zs-f OCCURS 0", path: "g", type: Basic.TableType},
    {code: "f TYPE REF TO ty, g LIKE zs-f->x", path: "g", type: Basic.IntegerType},
    {code: "f TYPE REF TO ty, g LIKE zs-f->*", path: "g", type: Basic.StructureType},
    {code: "BEGIN OF sub, h TYPE i, k LIKE zs-sub-h, END OF sub", path: "sub-k", type: Basic.IntegerType},
    {code: "f TYPE i, BEGIN OF sub, k LIKE zs-f, END OF sub", path: "sub-k", type: Basic.IntegerType},
    {code: "BEGIN OF sub, h TYPE i, END OF sub, k LIKE zs-sub-h", path: "k", type: Basic.IntegerType},
    {code: "BEGIN OF sub, h TYPE i, END OF sub, k LIKE zs-sub", path: "k", type: Basic.StructureType},
  ];
  for (const {code, path, type} of data) {
    it("DATA, " + code, () => {
      const abap = `DATA: BEGIN OF zs, ${code}, END OF zs.`;
      expect(issues(abap)).to.deep.equal([]);
      expect(component(top(abap).findVariable("zs")?.getType(), path)).to.be.instanceof(type);
    });
  }

  const types: {code: string, path: string, type: any}[] = [
    {code: "f TYPE i, g TYPE zs-f", path: "g", type: Basic.IntegerType},
    {code: "f TYPE i, g TYPE REF TO zs-f", path: "g", type: Basic.DataReference},
    {code: "f TYPE i, g TYPE STANDARD TABLE OF zs-f WITH EMPTY KEY", path: "g", type: Basic.TableType},
    {code: "f TYPE i, g TYPE RANGE OF zs-f", path: "g", type: Basic.TableType},
    {code: "BEGIN OF sub, h TYPE i, k TYPE zs-sub-h, END OF sub", path: "sub-k", type: Basic.IntegerType},
    {code: "BEGIN OF sub, h TYPE i, END OF sub, k TYPE zs-sub", path: "k", type: Basic.StructureType},
  ];
  for (const {code, path, type} of types) {
    it("TYPES, " + code, () => {
      const abap = `TYPES: BEGIN OF zs, ${code}, END OF zs.`;
      expect(issues(abap)).to.deep.equal([]);
      expect(component(top(abap).findType("zs")?.getType(), path)).to.be.instanceof(type);
    });
  }

  for (const code of [
    "CONSTANTS: BEGIN OF zs, f TYPE i VALUE 1, g LIKE zs-f VALUE 2, END OF zs.",
    form("STATICS: BEGIN OF zs, f TYPE i, g LIKE zs-f, END OF zs."),
    "DATA: BEGIN OF zs OCCURS 0, f TYPE i, g LIKE zs-f, END OF zs.",
    "DATA: BEGIN OF COMMON PART cp. DATA: BEGIN OF zs, f TYPE i, g LIKE zs-f, END OF zs. DATA END OF COMMON PART cp.",
    "DATA: BEGIN OF zs-a, f TYPE i, g LIKE zs-a-f, END OF zs-a.",
    "DATA: BEGIN OF zs. INCLUDE TYPE ty AS grp. DATA: g LIKE zs-x, h LIKE zs-grp, END OF zs.",
    "DATA: BEGIN OF zs, f TYPE ty. INCLUDE STRUCTURE zs-f. DATA END OF zs.",
    "TYPES: BEGIN OF zs, f TYPE ty. INCLUDE TYPE zs-f. TYPES END OF zs.",
    "TYPES: BEGIN OF zs. INCLUDE TYPE unknown_dictionary. TYPES: g TYPE zs-field, END OF zs.",
    cls("DATA: BEGIN OF s, f TYPE i, g LIKE s-f, h LIKE lcl=>s-f, i LIKE ref->s-f, j LIKE lcl=>ref->s-f, END OF s."),
    cls("CLASS-DATA: BEGIN OF s, BEGIN OF t1, h TYPE i, k LIKE lcl=>s-t1-h, l LIKE s-t1-h, END OF t1, m LIKE ref->s-t1, END OF s."),
    cls("CONSTANTS: BEGIN OF c, f TYPE i VALUE 1, g LIKE c-f VALUE 2, h LIKE lcl=>c-f VALUE 3, END OF c."),
    cls("TYPES: BEGIN OF zty, f TYPE i, g TYPE zty-f, h TYPE lcl=>zty-f, i TYPE ref->zty-f, END OF zty."),
    `INTERFACE lif.
      DATA ref TYPE REF TO lif.
      DATA: BEGIN OF s, f TYPE i, g LIKE s-f, h LIKE lif=>s-f, i LIKE ref->s-f, END OF s.
      TYPES: BEGIN OF zty, f TYPE i, g TYPE zty-f, h TYPE lif=>zty-f, END OF zty.
    ENDINTERFACE.`,
  ]) {
    it("possible, " + code, () => {
      expect(issues(code)).to.deep.equal([]);
    });
  }

  for (const code of [
    "DATA: BEGIN OF zs, f TYPE i, g LIKE zs, END OF zs.",
    "DATA: BEGIN OF zs, f TYPE i, g LIKE zs-h, h TYPE i, END OF zs.",
    "DATA: BEGIN OF zs, f TYPE i, g LIKE zs-g, END OF zs.",
    "DATA: BEGIN OF zs, f TYPE i, g LIKE zs-f-x, END OF zs.",
    "DATA: BEGIN OF zs, f TYPE i, g LIKE LINE OF zs-f, END OF zs.",
    "DATA: BEGIN OF zs, BEGIN OF zsub, h TYPE i, k LIKE zs-zsub, END OF zsub, END OF zs.",
    "DATA: BEGIN OF zs, BEGIN OF zsub, h TYPE i, k LIKE zsub-h, END OF zsub, END OF zs.",
    "DATA: BEGIN OF zs, f TYPE i, g TYPE zs-f, END OF zs.",
    "TYPES: BEGIN OF zs, f TYPE i, g LIKE zs-f, END OF zs.",
    "TYPES: BEGIN OF zs, f TYPE i, g TYPE zs, END OF zs.",
    "TYPES: BEGIN OF zs, f TYPE i, g TYPE zs-h, h TYPE i, END OF zs.",
    "TYPES: BEGIN OF zs, BEGIN OF zsub, h TYPE i, k TYPE zsub-h, END OF zsub, END OF zs.",
    "CONSTANTS: BEGIN OF zs, f TYPE i VALUE 1, g TYPE i VALUE zs-f, END OF zs.",
    cls("DATA: BEGIN OF s, f TYPE i, g LIKE s, END OF s."),
    cls("DATA: BEGIN OF s, f TYPE i, g LIKE lcl=>s, END OF s."),
    cls("DATA: BEGIN OF s, f TYPE i, g LIKE ref->s, END OF s."),
    cls("DATA: BEGIN OF s, f TYPE i, g LIKE lcl=>s-h, h TYPE i, END OF s."),
    cls("DATA: BEGIN OF s, f TYPE i, g TYPE lcl=>s-f, END OF s."),
  ]) {
    it("not possible, " + code, () => {
      expect(issues(code).length).to.be.greaterThan(0);
    });
  }

  // another structure with the same name, "f" is a string there
  const OUTER_DATA = "DATA: BEGIN OF zs, f TYPE string, z TYPE string, END OF zs.\n";
  const OUTER_TYPES = "TYPES: BEGIN OF zs, f TYPE string, z TYPE string, END OF zs.\n";
  const hidden: {name: string, code: string, compatible: string}[] = [
    {name: "FORM, the structure being declared comes first",
      code: OUTER_DATA + form("DATA: BEGIN OF zs, f TYPE i, g LIKE zs-f, END OF zs.\nDATA r TYPE REF TO &.\nGET REFERENCE OF zs-g INTO r."),
      compatible: "i"},
    {name: "FORM, a component that only the outer structure has",
      code: OUTER_DATA + form("DATA: BEGIN OF zs, f TYPE i, g LIKE zs-z, END OF zs.\nDATA r TYPE REF TO &.\nGET REFERENCE OF zs-g INTO r."),
      compatible: "string"},
    {name: "TYPES in a FORM, the structure being declared comes first",
      code: OUTER_TYPES + form("TYPES: BEGIN OF zs, f TYPE i, g TYPE zs-f, END OF zs.\nDATA s TYPE zs.\nDATA r TYPE REF TO &.\nGET REFERENCE OF s-g INTO r."),
      compatible: "i"},
    {name: "TYPES in a FORM, a component that only the outer structure has",
      code: OUTER_TYPES + form("TYPES: BEGIN OF zs, f TYPE i, g TYPE zs-z, END OF zs.\nDATA s TYPE zs.\nDATA r TYPE REF TO &.\nGET REFERENCE OF s-g INTO r."),
      compatible: "string"},
    {name: "TYPES in a class, the structure being declared comes first",
      code: OUTER_TYPES + cls("TYPES: BEGIN OF zs, f TYPE i, g TYPE zs-f, END OF zs.") +
        "\nDATA s TYPE lcl=>zs.\nDATA r TYPE REF TO &.\nGET REFERENCE OF s-g INTO r.",
      compatible: "i"},
    {name: "class, the variable of the program comes first",
      code: OUTER_DATA + cls("DATA: BEGIN OF zs, f TYPE i, g LIKE zs-f, END OF zs.") +
        "\nDATA o TYPE REF TO lcl.\nDATA r TYPE REF TO &.\nGET REFERENCE OF o->zs-g INTO r.",
      compatible: "string"},
    {name: "class, a component the variable of the program does not have",
      code: OUTER_DATA + cls("DATA: BEGIN OF zs, h TYPE i, g LIKE zs-h, END OF zs.") +
        "\nDATA o TYPE REF TO lcl.\nDATA r TYPE REF TO &.\nGET REFERENCE OF o->zs-g INTO r.",
      compatible: "i"},
    {name: "class, with the name of the class",
      code: OUTER_DATA + cls("DATA: BEGIN OF zs, f TYPE i, g LIKE lcl=>zs-f, END OF zs.") +
        "\nDATA o TYPE REF TO lcl.\nDATA r TYPE REF TO &.\nGET REFERENCE OF o->zs-g INTO r.",
      compatible: "i"},
  ];
  for (const {name, code, compatible} of hidden) {
    it("same name twice, " + name, () => {
      const other = compatible === "i" ? "string" : "i";
      expect(issues(code.replace("&", compatible))).to.deep.equal([]);
      expect(issues(code.replace("&", other)).length).to.equal(1);
    });
  }

  it("a structure named like one that is not known, the component is not checked", () => {
    expect(issues("DATA: BEGIN OF mara, matnr LIKE mara-matnr, END OF mara.")).to.deep.equal([]);
    expect(issues("TYPES: BEGIN OF mara, matnr TYPE mara-matnr, END OF mara.")).to.deep.equal([]);
  });

  it("references", () => {
    const found: string[] = [];
    const collect = (n: ISpaghettiScopeNode) => {
      for (const r of n.getData().references) {
        found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()} ${r.resolved?.getStart().getRow()}`);
      }
      n.getChildren().forEach(collect);
    };
    collect(top("DATA: BEGIN OF zs,\n f TYPE i,\n g LIKE zs-f,\n END OF zs."));
    expect(found).to.deep.equal(["Type zs -> zs 5"]);
  });

});
