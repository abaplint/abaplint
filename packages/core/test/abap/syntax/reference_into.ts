import {expect} from "chai";
import * as Basic from "../../../src/abap/types/basic";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";

const header = `
TYPES: BEGIN OF ty,
         k TYPE c LENGTH 3,
         v TYPE i,
       END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH UNIQUE KEY k.
DATA wa TYPE ty.
`;

function resolveType(abap: string, name: string): AbstractType | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, header + abap));
  reg.parse();
  const result = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run();
  expect(result.issues.map(i => i.getMessage())).to.deep.equal([]);
  return result.spaghetti.lookupPosition(new Position(1, 1), filename)?.findVariable(name)?.getType();
}

function expectRowReference(type: AbstractType | undefined) {
  expect(type).to.be.instanceof(Basic.DataReference);
  const row = (type as Basic.DataReference).getType();
  expect(row).to.be.instanceof(Basic.StructureType);
  expect((row as Basic.StructureType).getComponents().map(c => c.name)).to.deep.equal(["k", "v"]);
}

describe("syntax.ts, REFERENCE INTO in COLLECT and MODIFY", () => {

  it("COLLECT INTO itab REFERENCE INTO DATA", () => {
    expectRowReference(resolveType(`COLLECT wa INTO tab REFERENCE INTO DATA(ref).`, "ref"));
  });

  it("COLLECT INTO itab REFERENCE INTO a declared reference", () => {
    expectRowReference(resolveType(`DATA ref TYPE REF TO ty.
COLLECT wa INTO tab REFERENCE INTO ref.`, "ref"));
  });

  it("COLLECT INTO itab ASSIGNING FIELD-SYMBOL, the row type", () => {
    const type = resolveType(`COLLECT wa INTO tab ASSIGNING FIELD-SYMBOL(<fs>).
<fs>-v = 1.`, "<fs>");
    expect(type).to.be.instanceof(Basic.StructureType);
    expect((type as Basic.StructureType).getComponents().map(c => c.name)).to.deep.equal(["k", "v"]);
  });

  it("COLLECT INTO itab ASSIGNING CASTING", () => {
    expect(resolveType(`FIELD-SYMBOLS <fs> TYPE ty.
COLLECT wa INTO tab ASSIGNING <fs> CASTING.`, "<fs>")).to.be.instanceof(Basic.StructureType);
  });

  it("COLLECT INTO itab ASSIGNING CASTING, another type", () => {
    expect(resolveType(`TYPES x8 TYPE x LENGTH 8.
FIELD-SYMBOLS <fs> TYPE x8.
COLLECT wa INTO tab ASSIGNING <fs> CASTING.`, "<fs>")).to.be.instanceof(Basic.HexType);
  });

  it("MODIFY TABLE REFERENCE INTO DATA", () => {
    expectRowReference(resolveType(`MODIFY TABLE tab FROM wa REFERENCE INTO DATA(ref).`, "ref"));
  });

  it("MODIFY INDEX REFERENCE INTO DATA", () => {
    expectRowReference(resolveType(`MODIFY tab FROM wa INDEX 1 REFERENCE INTO DATA(ref).`, "ref"));
  });

  it("MODIFY TABLE ASSIGNING ELSE UNASSIGN", () => {
    expect(resolveType(`FIELD-SYMBOLS <fs> TYPE ty.
MODIFY TABLE tab FROM wa ASSIGNING <fs> ELSE UNASSIGN.`, "<fs>")).to.be.instanceof(Basic.StructureType);
  });

  it("READ TABLE ASSIGNING ELSE UNASSIGN, inline", () => {
    expect(resolveType(`READ TABLE tab INDEX 1 ASSIGNING FIELD-SYMBOL(<fs>) ELSE UNASSIGN.`, "<fs>"))
      .to.be.instanceof(Basic.StructureType);
  });

  it("LOOP ASSIGNING ELSE UNASSIGN, inline", () => {
    expect(resolveType(`LOOP AT tab ASSIGNING FIELD-SYMBOL(<fs>) ELSE UNASSIGN WHERE v = 1.
ENDLOOP.`, "<fs>")).to.be.instanceof(Basic.StructureType);
  });
});

function issues(abap: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", header + abap));
  reg.parse();
  return new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().issues.map(i => i.getMessage());
}

describe("syntax.ts, REFERENCE INTO in APPEND and INSERT", () => {
  const stab = `DATA stab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.\n`;

  it("APPEND REFERENCE INTO DATA", () => {
    expectRowReference(resolveType(stab + `APPEND wa TO stab REFERENCE INTO DATA(ref).`, "ref"));
  });

  it("APPEND REFERENCE INTO an unknown variable, error", () => {
    expect(issues(stab + `APPEND wa TO stab REFERENCE INTO lr_unknown.`).join()).to.contain("lr_unknown");
  });

  it("APPEND REFERENCE INTO a declared reference", () => {
    expect(issues(stab + `DATA ref TYPE REF TO ty.
APPEND wa TO stab REFERENCE INTO ref.`)).to.deep.equal([]);
  });

  it("INSERT INTO TABLE REFERENCE INTO DATA", () => {
    expectRowReference(resolveType(`INSERT wa INTO TABLE tab REFERENCE INTO DATA(ref).`, "ref"));
  });

  it("INSERT INTO itab INDEX REFERENCE INTO DATA", () => {
    expectRowReference(resolveType(stab + `INSERT wa INTO stab INDEX 1 REFERENCE INTO DATA(ref).`, "ref"));
  });

  it("INSERT INTO itab INDEX REFERENCE INTO an unknown variable, error", () => {
    expect(issues(stab + `INSERT wa INTO stab INDEX 1 REFERENCE INTO lr_unknown.`).join()).to.contain("lr_unknown");
  });

  it("INSERT INTO TABLE REFERENCE INTO an unknown variable, error", () => {
    expect(issues(`INSERT wa INTO TABLE tab REFERENCE INTO lr_unknown.`).join()).to.contain("lr_unknown");
  });

  it("INSERT INTO a hashed table, index operation, error", () => {
    expect(issues(`DATA htab TYPE HASHED TABLE OF ty WITH UNIQUE KEY k.
INSERT wa INTO htab INDEX 1.`).join()).to.contain("hashed table");
  });
});
