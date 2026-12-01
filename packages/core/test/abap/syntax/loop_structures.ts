import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import * as Structures from "../../../src/abap/3_structures/structures";
import {StatementNode, StructureNode} from "../../../src/abap/nodes";
import {IStructure} from "../../../src/abap/3_structures/structures/_structure";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {isLoopEnd, isLoopStart, isLoopStructure} from "../../../src/abap/5_syntax/_loop_structures";

const loops: {type: new () => IStructure, abap: string}[] = [
  {type: Structures.Loop, abap: "LOOP AT itab INTO wa.\nENDLOOP."},
  {type: Structures.LoopAtScreen, abap: "LOOP AT SCREEN.\nENDLOOP."},
  {type: Structures.LoopExtract, abap: "LOOP.\nENDLOOP."},
  {type: Structures.Do, abap: "DO 3 TIMES.\nENDDO."},
  {type: Structures.While, abap: "WHILE wa = 1.\nENDWHILE."},
  {type: Structures.Select, abap: "SELECT * FROM scarr INTO wa.\nENDSELECT."},
  {type: Structures.With, abap: "WITH +tmp AS ( SELECT carrid FROM scarr )\n  SELECT * FROM +tmp INTO @DATA(row).\nENDWITH."},
  {type: Structures.Provide, abap: "PROVIDE FIELDS * FROM itab INTO wa VALID flag BOUNDS lower AND upper BETWEEN 1 AND 9.\nENDPROVIDE."},
];

function parse(abap: string): StructureNode {
  const file = new MemoryFile("zloop.prog.abap", abap);
  const reg = new Registry().addFile(file).parse();
  const structure = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStructure();
  expect(structure, abap).to.not.equal(undefined);
  return structure!;
}

function last(node: StructureNode): StatementNode {
  const child = node.getLastChild();
  expect(child).to.be.instanceOf(StatementNode);
  return child as StatementNode;
}

describe("loop structures and statements", () => {
  for (const l of loops) {
    it(l.type.name, () => {
      const found = parse(l.abap).findFirstStructure(l.type);
      expect(found, l.type.name).to.not.equal(undefined);
      expect(isLoopStructure(found!.get())).to.equal(true);
      expect(isLoopStart(found!.getFirstStatement()!.get())).to.equal(true);
      expect(isLoopEnd(last(found!).get())).to.equal(true);
    });
  }

  it("not loops: IF, CASE, AT, TRY", () => {
    const top = parse(`IF wa = 1.
ENDIF.
CASE wa.
ENDCASE.
LOOP AT itab INTO wa.
  AT FIRST.
  ENDAT.
ENDLOOP.
TRY.
  CATCH cx_root.
ENDTRY.`);
    for (const s of [Structures.If, Structures.Case, Structures.AtFirst, Structures.Try]) {
      const found = top.findFirstStructure(s)!;
      expect(isLoopStructure(found.get()), found.get().constructor.name).to.equal(false);
      expect(isLoopStart(found.getFirstStatement()!.get())).to.equal(false);
      expect(isLoopEnd(last(found).get())).to.equal(false);
    }
  });
});
