import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {getABAPObjects} from "../../get_abap";

function run(abap: string, files: MemoryFile[] = []): string[] {
  const reg = new Registry();
  reg.addFiles(files);
  reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
  reg.parse();
  const ret: string[] = [];
  for (const obj of getABAPObjects(reg)) {
    for (const file of obj.getABAPFiles()) {
      if (file.getStructure() === undefined) {
        throw new Error("parser error");
      }
    }
    ret.push(...new SyntaxLogic(reg, obj).run().issues.map(i => i.getMessage()));
  }
  return ret;
}

const types = `
TYPES: BEGIN OF ty_s1, a TYPE c LENGTH 5, b TYPE i, END OF ty_s1.
TYPES: BEGIN OF ty_s2, a TYPE i, b TYPE c LENGTH 5, END OF ty_s2.
TYPES: BEGIN OF ty_mix1, a TYPE c LENGTH 5, n TYPE i, b TYPE c LENGTH 10, END OF ty_mix1.
TYPES: BEGIN OF ty_mix3, x TYPE c LENGTH 7, n TYPE i, y TYPE c LENGTH 8, END OF ty_mix3.
TYPES: BEGIN OF ty_ok1, a TYPE c LENGTH 5, b TYPE c LENGTH 10, END OF ty_ok1.
TYPES: BEGIN OF ty_ok2, x TYPE c LENGTH 7, y TYPE c LENGTH 8, END OF ty_ok2.
TYPES: BEGIN OF ty_ok4, x TYPE c LENGTH 5, n TYPE i, y TYPE c LENGTH 7, z TYPE c LENGTH 3, END OF ty_ok4.
TYPES: BEGIN OF c1x1, a TYPE c LENGTH 1, b TYPE x LENGTH 1, END OF c1x1.
TYPES: BEGIN OF c1c1, a TYPE c LENGTH 1, b TYPE c LENGTH 1, END OF c1c1.
TYPES: BEGIN OF c1i, a TYPE c LENGTH 1, i TYPE i, END OF c1i.
TYPES: BEGIN OF c2i, a TYPE c LENGTH 2, i TYPE i, END OF c2i.
TYPES: BEGIN OF c3i, a TYPE c LENGTH 3, i TYPE i, END OF c3i.
TYPES: BEGIN OF c1s, a TYPE c LENGTH 1, END OF c1s.
TYPES: BEGIN OF c2s, a TYPE c LENGTH 2, END OF c2s.
TYPES: BEGIN OF c3s, a TYPE c LENGTH 3, END OF c3s.
TYPES: BEGIN OF c11i, a TYPE c LENGTH 1, b TYPE c LENGTH 1, i TYPE i, END OF c11i.
TYPES: BEGIN OF ii8, a TYPE i, b TYPE int8, END OF ii8.
TYPES: BEGIN OF iii, a TYPE i, b TYPE i, c TYPE i, END OF iii.
TYPES: BEGIN OF x1i, a TYPE x LENGTH 1, i TYPE i, END OF x1i.
TYPES: BEGIN OF x2i, a TYPE x LENGTH 2, i TYPE i, END OF x2i.
TYPES: BEGIN OF p8s, a TYPE p LENGTH 8, END OF p8s.
TYPES: BEGIN OF p4s, a TYPE p LENGTH 4, END OF p4s.
TYPES: BEGIN OF i1, a TYPE i, END OF i1.
TYPES: BEGIN OF i2, a TYPE i, b TYPE i, END OF i2.
TYPES: BEGIN OF c2ii, a TYPE c LENGTH 2, i TYPE i, j TYPE i, END OF c2ii.
TYPES: BEGIN OF c1ic2, a TYPE c LENGTH 1, i TYPE i, c TYPE c LENGTH 2, END OF c1ic2.
TYPES: BEGIN OF s35, a TYPE c LENGTH 3, b TYPE c LENGTH 5, END OF s35.
TYPES: BEGIN OF s53, a TYPE c LENGTH 5, b TYPE c LENGTH 3, END OF s53.
TYPES: BEGIN OF deep, a TYPE c LENGTH 5, s TYPE string, END OF deep.`;

function assign(target: string, source: string, statement = "="): string {
  const move = statement === "MOVE" ? `MOVE ls_source TO ls_target.` : `ls_target = ls_source.`;
  return `${types}
DATA ls_source TYPE ${source}.
DATA ls_target TYPE ${target}.
START-OF-SELECTION.
  ${move}`;
}

// Conversion between flat structures: the Unicode fragment views have to match over the length of the
// shorter structure, the last fragment of the one with fewer fragments may be the start of the other's
describe("syntax.ts, assignment between flat structures, Unicode fragment view", () => {

  const errors: [string, string, string][] = [
    ["ty_s2", "ty_s1", "c5 | i -> i | c5"],
    ["ty_mix3", "ty_mix1", "c5 | i | c10 -> c7 | i | c8"],
    ["c1c1", "c1x1", "c | x -> c2"],
    ["c2i", "c1i", "c1, gap | i -> c2 | i"],
    ["c2i", "c3i", "c3 | i -> c2 | i"],
    ["c3i", "c2i", "c2 | i -> c3 | i"],
    ["c2s", "c1i", "c1, gap | i -> c2"],
    ["c1i", "c2s", "c2 -> c1, gap | i"],
    ["c11i", "c3s", "c3 -> c2 | i"],
    ["iii", "ii8", "i, gap | int8 -> i i i"],
    ["x2i", "x1i", "x1, gap | i -> x2 | i"],
    ["p4s", "p8s", "p LENGTH 8 -> p LENGTH 4"],
  ];
  for (const [target, source, description] of errors) {
    it(`error, ${description}`, () => {
      expect(run(assign(target, source)).length).to.equal(1);
    });
  }

  it("error, MOVE TO", () => {
    expect(run(assign("ty_mix3", "ty_mix1", "MOVE")).length).to.equal(1);
  });

  const ok: [string, string, string][] = [
    ["ty_ok2", "ty_ok1", "one character-like fragment of 15 on both sides"],
    ["ty_ok4", "ty_mix1", "c5 | i | c10 -> c5 | i | c7 c3"],
    ["i2", "i1", "i -> i i"],
    ["i1", "i2", "i i -> i"],
    ["c2ii", "c2i", "c2 | i -> c2 | i | i"],
    ["c2i", "c2ii", "c2 | i | i -> c2 | i"],
    ["c1ic2", "c1i", "c1 | i -> c1 | i | c2"],
    ["c1i", "c1ic2", "c1 | i | c2 -> c1 | i"],
    ["c2i", "c1s", "c1 -> c2 | i"],
    ["s53", "s35", "c3 c5 -> c5 c3"],
    ["ty_s1", "ty_s1", "the same type"],
    ["deep", "deep", "the same deep type"],
  ];
  for (const [target, source, description] of ok) {
    it(`ok, ${description}`, () => {
      expect(run(assign(target, source))).to.deep.equal([]);
    });
  }

  it("ok, void component", () => {
    const abap = `
TYPES: BEGIN OF ty_void, a TYPE zvoided, b TYPE i, END OF ty_void.
TYPES: BEGIN OF ty_other, a TYPE i, b TYPE c LENGTH 5, END OF ty_other.
DATA ls_source TYPE ty_void.
DATA ls_target TYPE ty_other.
START-OF-SELECTION.
  ls_target = ls_source.`;
    expect(run(abap)).to.deep.equal([]);
  });

  const named = `
TYPES: BEGIN OF ty_inc, a TYPE c LENGTH 2, END OF ty_inc.
TYPES BEGIN OF ty_grp.
INCLUDE TYPE ty_inc AS g.
TYPES i TYPE i.
TYPES END OF ty_grp.
TYPES: BEGIN OF ty_flat, a TYPE c LENGTH 2, i TYPE i, END OF ty_flat.
TYPES: BEGIN OF ty_c4i, a TYPE c LENGTH 4, i TYPE i, END OF ty_c4i.
DATA ls_grp TYPE ty_grp.
DATA ls_flat TYPE ty_flat.
DATA ls_c4i TYPE ty_c4i.
START-OF-SELECTION.
`;

  it("ok, a named include, the group is no field of its own", () => {
    expect(run(named + "ls_grp = ls_flat.")).to.deep.equal([]);
    expect(run(named + "ls_flat = ls_grp.")).to.deep.equal([]);
  });

  it("error, a named include, c4 | i -> c2 | i", () => {
    expect(run(named + "ls_grp = ls_c4i.").length).to.equal(1);
  });

  // an included structure is aligned like a substructure, per the ABAP keyword documentation
  const included = `
TYPES: BEGIN OF ty_inc, b TYPE c LENGTH 1, i TYPE i, END OF ty_inc.
TYPES: BEGIN OF ty_ic, i TYPE i, c TYPE c LENGTH 1, END OF ty_ic.
DATA: BEGIN OF nested, a TYPE c LENGTH 1, s TYPE ty_inc, END OF nested.
DATA BEGIN OF included.
DATA a TYPE c LENGTH 1.
INCLUDE TYPE ty_inc.
DATA END OF included.
DATA BEGIN OF named.
DATA a TYPE c LENGTH 1.
INCLUDE TYPE ty_inc AS g.
DATA END OF named.
DATA: BEGIN OF flat, a TYPE c LENGTH 1, b TYPE c LENGTH 1, i TYPE i, END OF flat.
DATA BEGIN OF x_included.
DATA a TYPE x LENGTH 1.
INCLUDE TYPE ty_inc.
DATA z TYPE x LENGTH 1.
DATA END OF x_included.
DATA: BEGIN OF x_flat, a TYPE x LENGTH 1, b TYPE c LENGTH 1, i TYPE i, z TYPE x LENGTH 1, END OF x_flat.
DATA BEGIN OF trailing.
INCLUDE TYPE ty_ic.
DATA d TYPE c LENGTH 1.
DATA END OF trailing.
DATA: BEGIN OF trailing_nested, s TYPE ty_ic, d TYPE c LENGTH 1, END OF trailing_nested.
DATA: BEGIN OF trailing_flat, i TYPE i, c TYPE c LENGTH 1, d TYPE c LENGTH 1, END OF trailing_flat.
TYPES BEGIN OF ty_outer.
TYPES o TYPE c LENGTH 1.
INCLUDE TYPE ty_inc.
TYPES END OF ty_outer.
DATA BEGIN OF twice.
INCLUDE TYPE ty_ic.
INCLUDE TYPE ty_ic AS second SUFFIX _2.
DATA END OF twice.
DATA: BEGIN OF twice_nested, s1 TYPE ty_ic, s2 TYPE ty_ic, END OF twice_nested.
DATA BEGIN OF outer_included.
DATA a TYPE c LENGTH 1.
INCLUDE TYPE ty_outer.
DATA END OF outer_included.
DATA: BEGIN OF outer_nested, a TYPE c LENGTH 1, s TYPE ty_outer, END OF outer_nested.
DATA: BEGIN OF outer_flat, a TYPE c LENGTH 2, s TYPE ty_inc, END OF outer_flat.
START-OF-SELECTION.
`;

  it("ok, a plain include has the alignment gap of a substructure", () => {
    expect(run(included + "nested = included.")).to.deep.equal([]);
    expect(run(included + "included = nested.")).to.deep.equal([]);
    expect(run(included + "nested = named.")).to.deep.equal([]);
  });

  it("error, a plain include against the same fields without the gap", () => {
    expect(run(included + "flat = included.").length).to.equal(1);
    expect(run(included + "flat = named.").length).to.equal(1);
    expect(run(included + "x_flat = x_included.").length).to.equal(1);
  });

  it("a plain include ends at a multiple of its alignment", () => {
    expect(run(included + "trailing_nested = trailing.")).to.deep.equal([]);
    expect(run(included + "trailing_flat = trailing.").length).to.equal(1);
  });

  it("ok, two includes of the same type are two substructures", () => {
    expect(run(included + "twice_nested = twice.")).to.deep.equal([]);
  });

  it("an include in an included structure", () => {
    expect(run(included + "outer_nested = outer_included.")).to.deep.equal([]);
    expect(run(included + "outer_flat = outer_included.").length).to.equal(1);
  });

  // a dictionary .INCLUDE is aligned like a substructure too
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
  function field(name: string, datatype: string, leng: string): string {
    return `<DD03P><FIELDNAME>${name}</FIELDNAME><DATATYPE>${datatype}</DATATYPE><LENG>${leng}</LENG></DD03P>`;
  }
  function include(fieldname: string, structure: string): string {
    return `<DD03P><FIELDNAME>${fieldname}</FIELDNAME><PRECFIELD>${structure}</PRECFIELD><COMPTYPE>S</COMPTYPE></DD03P>`;
  }
  const ddic = [
    tabl("ZINC", [field("B", "CHAR", "000001"), field("I", "INT4", "000010")]),
    tabl("ZSTR", [field("A", "CHAR", "000001"), include(".INCLUDE", "ZINC")]),
    tabl("ZIC", [field("I", "INT4", "000010"), field("C", "CHAR", "000001")]),
    tabl("ZSUF", [include(".INCLU-_2", "ZIC"), field("D", "CHAR", "000001")]),
    tabl("ZAPP", [field("A", "CHAR", "000001"), include(".INCLU--AP", "ZINC")]),
  ];
  const dictionary = `
DATA: BEGIN OF nested, a TYPE c LENGTH 1, s TYPE zinc, END OF nested.
DATA: BEGIN OF flat, a TYPE c LENGTH 1, b TYPE c LENGTH 1, i TYPE i, END OF flat.
DATA included TYPE zstr.
DATA: BEGIN OF suffix_nested, s TYPE zic, d TYPE c LENGTH 1, END OF suffix_nested.
DATA: BEGIN OF suffix_flat, i TYPE i, c TYPE c LENGTH 1, d TYPE c LENGTH 1, END OF suffix_flat.
DATA suffix TYPE zsuf.
DATA appended TYPE zapp.
START-OF-SELECTION.
`;

  it("ok, a dictionary .INCLUDE has the alignment gap of a substructure", () => {
    expect(run(dictionary + "nested = included.", ddic)).to.deep.equal([]);
    expect(run(dictionary + "included = nested.", ddic)).to.deep.equal([]);
    expect(run(dictionary + "suffix_nested = suffix.", ddic)).to.deep.equal([]);
  });

  it("error, a dictionary .INCLUDE against the same fields without the gap", () => {
    expect(run(dictionary + "flat = included.", ddic).length).to.equal(1);
    expect(run(dictionary + "included = flat.", ddic).length).to.equal(1);
    expect(run(dictionary + "suffix_flat = suffix.", ddic).length).to.equal(1);
  });

  it("an append has the alignment gap of a substructure too", () => {
    expect(run(dictionary + "nested = appended.", ddic)).to.deep.equal([]);
    expect(run(dictionary + "appended = included.", ddic)).to.deep.equal([]);
    expect(run(dictionary + "flat = appended.", ddic).length).to.equal(1);
  });
});
