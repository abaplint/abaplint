import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Table} from "../../../src/objects";
import {IStructureComponent, StructureType, UnknownType, VoidType} from "../../../src/abap/types/basic";
import {getABAPObjects} from "../../get_abap";

/** name, its includes from the outside in, and the names of the components of each included type; "+" is an append */
function dump(components: readonly IStructureComponent[]): string[] {
  return components.map(c => {
    const includes = (c.includes ?? []).map(i =>
      `${i.append === true ? "+" : ""}${i.name}(${i.type.getComponents().map(t => t.name).join(" ")})`);
    return [c.name + (c.asInclude === true ? "*" : ""), ...includes].join(" ");
  });
}

function structureOf(type: unknown): StructureType {
  expect(type).to.be.instanceof(StructureType);
  return type as StructureType;
}

function find(structure: StructureType, name: string): IStructureComponent {
  const found = structure.getComponents().find(c => c.name === name);
  expect(found, name).to.not.equal(undefined);
  return found!;
}

describe("syntax.ts, the includes of a structure, INCLUDE TYPE and INCLUDE STRUCTURE", () => {
  function run(abap: string, name = "ls"): {type: unknown, issues: string[]} {
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const result = new SyntaxLogic(reg, getABAPObjects(reg)[0]).run();
    const scope = result.spaghetti.getFirstChild()?.getFirstChild();
    return {
      type: scope?.findVariable(name)?.getType(),
      issues: result.issues.map(i => i.getMessage()),
    };
  }

  const ta = `TYPES: BEGIN OF ta, x TYPE i, y TYPE c LENGTH 1, END OF ta.\n`;

  it("no include", () => {
    const type = structureOf(run(ta + `DATA ls TYPE ta.`).type);
    expect(type.getComponents().every(c => c.includes === undefined)).to.equal(true);
  });

  it("INCLUDE TYPE, the include has the included type", () => {
    const type = structureOf(run(ta + `
DATA la TYPE ta.
DATA BEGIN OF ls.
DATA k TYPE i.
INCLUDE TYPE ta.
DATA END OF ls.`).type);
    expect(dump(type.getComponents())).to.deep.equal(["k", "x ta(x y)", "y ta(x y)"]);
    expect(find(type, "x").includes![0].type.getQualifiedName()).to.equal("ta");
    expect(find(type, "x").includes![0].append).to.equal(undefined);
  });

  it("AS and SUFFIX, the included type has neither the group nor the suffix", () => {
    const type = structureOf(run(ta + `
DATA BEGIN OF ls.
INCLUDE TYPE ta AS g RENAMING WITH SUFFIX _s.
DATA END OF ls.`).type);
    expect(dump(type.getComponents())).to.deep.equal(["x_s ta(x y)", "y_s ta(x y)", "g* ta(x y)"]);
    const group = find(type, "g");
    expect(group.includes![0]).to.equal(find(type, "x_s").includes![0]);
    expect(group.includes![0].type).to.equal(group.type);
  });

  it("the same type twice, two includes with one type", () => {
    const type = structureOf(run(ta + `
DATA BEGIN OF ls.
INCLUDE TYPE ta.
INCLUDE TYPE ta AS g RENAMING WITH SUFFIX _2.
DATA END OF ls.`).type);
    const first = find(type, "x").includes![0];
    const second = find(type, "x_2").includes![0];
    expect(first).to.not.equal(second);
    expect(first.type).to.equal(second.type);
  });

  it("an include in an included type", () => {
    const type = structureOf(run(ta + `
TYPES BEGIN OF tb.
TYPES m TYPE i.
INCLUDE TYPE ta AS h RENAMING WITH SUFFIX _1.
TYPES END OF tb.
DATA BEGIN OF ls.
INCLUDE TYPE tb AS g RENAMING WITH SUFFIX _2.
DATA END OF ls.`).type);
    expect(dump(type.getComponents())).to.deep.equal([
      "m_2 tb(m x_1 y_1 h)",
      "x_1_2 tb(m x_1 y_1 h) ta(x y)",
      "y_1_2 tb(m x_1 y_1 h) ta(x y)",
      "h_2* tb(m x_1 y_1 h) ta(x y)",
      "g* tb(m x_1 y_1 h)",
    ]);
  });

  it("INCLUDE STRUCTURE, the type of the data object, also of a header line", () => {
    const object = structureOf(run(ta + `
DATA la TYPE ta.
DATA BEGIN OF ls.
INCLUDE STRUCTURE la.
DATA END OF ls.`).type);
    expect(dump(object.getComponents())).to.deep.equal(["x la(x y)", "y la(x y)"]);

    const header = structureOf(run(ta + `
DATA lt TYPE STANDARD TABLE OF ta WITH DEFAULT KEY WITH HEADER LINE.
DATA BEGIN OF ls.
INCLUDE STRUCTURE lt AS g.
DATA END OF ls.`).type);
    expect(dump(header.getComponents())).to.deep.equal(["x lt(x y)", "y lt(x y)", "g* lt(x y)"]);
  });

  it("the type of the include is void", () => {
    expect(run(`
DATA BEGIN OF ls.
DATA k TYPE i.
INCLUDE TYPE something_void.
DATA END OF ls.`).type).to.be.instanceof(VoidType);
  });

  it("a component with a reference to its own structure", () => {
    const {type, issues} = run(`
TYPES BEGIN OF tn.
TYPES next TYPE REF TO tn.
TYPES END OF tn.
DATA BEGIN OF ls.
INCLUDE TYPE tn.
DATA END OF ls.
DATA lt LIKE STANDARD TABLE OF ls WITH DEFAULT KEY.
ls = ls.
APPEND ls TO lt.`);
    expect(issues).to.deep.equal([]);
    expect(dump(structureOf(type).getComponents())).to.deep.equal(["next tn(next)"]);
  });
});

describe("Table, the includes of a dictionary structure", () => {
  function tabl(name: string, fields: string[]): MemoryFile {
    return new MemoryFile(name.toLowerCase() + ".tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
${fields.join("\n")}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);
  }
  function char(name: string): string {
    return `<DD03P><FIELDNAME>${name}</FIELDNAME><DATATYPE>CHAR</DATATYPE><LENG>000001</LENG></DD03P>`;
  }
  function include(fieldname: string, structure: string, group = ""): string {
    const groupname = group === "" ? "" : `<GROUPNAME>${group}</GROUPNAME>`;
    return `<DD03P><FIELDNAME>${fieldname}</FIELDNAME><PRECFIELD>${structure}</PRECFIELD>${groupname}<COMPTYPE>S</COMPTYPE></DD03P>`;
  }

  const files = [
    tabl("ZINNER", [char("A")]),
    tabl("ZOTHER", [char("O")]),
    tabl("ZPLAIN", [char("K"), include(".INCLUDE", "ZINNER")]),
    tabl("ZGROUP", [include(".INCLUDE", "ZINNER", "G")]),
    tabl("ZSUFFIX", [include(".INCLU-_S", "ZINNER", "G"), include(".INCLU-_T", "ZINNER")]),
    tabl("ZAPPEND", [char("K"), include(".INCLU--AP", "ZINNER"), include(".INCLU--AP", "ZOTHER")]),
    // an include with a group inside an append, an append inside an include, an append of an append
    tabl("ZAPGROUP", [char("K"), include(".INCLU--AP", "ZGROUP")]),
    tabl("ZINCAPPEND", [char("M"), include(".INCLU-_S", "ZAPPEND", "H")]),
    tabl("ZAPAP", [char("M"), include(".INCLU--AP", "ZAPPEND")]),
    tabl("ZMISSING", [char("K"), include(".INCLUDE", "ZNOTFOUND")]),
  ];

  function parse(name: string): unknown {
    const reg = new Registry().addFiles(files).parse();
    return (reg.getObject("TABL", name) as Table).parseType(reg);
  }

  const tests: [string, string[]][] = [
    ["ZINNER", ["A"]],
    ["ZPLAIN", ["K", "A ZINNER(A)"]],
    ["ZGROUP", ["G* ZINNER(A)", "A ZINNER(A)"]],
    ["ZSUFFIX", ["G* ZINNER(A)", "A_S ZINNER(A)", "A_T ZINNER(A)"]],
    ["ZAPPEND", ["K", "A +ZINNER(A)", "O +ZOTHER(O)"]],
    ["ZAPGROUP", ["K", "G* +ZGROUP(G A) ZINNER(A)", "A +ZGROUP(G A) ZINNER(A)"]],
    ["ZINCAPPEND", ["M", "H* ZAPPEND(K A O)", "K_S ZAPPEND(K A O)",
      "A_S ZAPPEND(K A O) +ZINNER(A)", "O_S ZAPPEND(K A O) +ZOTHER(O)"]],
    ["ZAPAP", ["M", "K +ZAPPEND(K A O)", "A +ZAPPEND(K A O) +ZINNER(A)", "O +ZAPPEND(K A O) +ZOTHER(O)"]],
  ];
  for (const [name, expected] of tests) {
    it(name, () => {
      expect(dump(structureOf(parse(name)).getComponents())).to.deep.equal(expected);
    });
  }

  it("the group and its components have the same include, two includes of one structure do not", () => {
    const type = structureOf(parse("ZSUFFIX"));
    const group = find(type, "G");
    expect(group.includes![0]).to.equal(find(type, "A_S").includes![0]);
    expect(group.includes![0].type).to.equal(group.type);
    expect(group.includes![0]).to.not.equal(find(type, "A_T").includes![0]);
    expect(group.includes![0].type.getDDICName()).to.equal("ZINNER");
  });

  it("an include that is not found, the structure is not known", () => {
    const type = parse("ZMISSING");
    expect(type instanceof UnknownType || type instanceof VoidType).to.equal(true);
  });
});
