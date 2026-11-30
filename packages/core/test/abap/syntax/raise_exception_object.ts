import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";

// the operand of RAISE EXCEPTION lx is checked once

function run(abap: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  const result = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run();
  return {issues: result.issues.map(i => i.getMessage()), top: result.spaghetti.getTop()};
}

function readReferences(node: ISpaghettiScopeNode, name: string): number {
  let count = node.getData().references
    .filter(r => r.referenceType === ReferenceType.DataReadReference && r.resolved?.getName() === name).length;
  for (const child of node.getChildren()) {
    count += readReferences(child, name);
  }
  return count;
}

describe("syntax.ts, RAISE EXCEPTION of an exception object", () => {

  it("one read reference to the exception object", () => {
    const result = run(`
START-OF-SELECTION.
  DATA lx TYPE REF TO cx_root.
  RAISE EXCEPTION lx.`);
    expect(result.issues).to.deep.equal([]);
    expect(readReferences(result.top, "lx")).to.equal(1);
  });

  it("one read reference, also for a RESUMABLE exception", () => {
    const result = run(`
START-OF-SELECTION.
  DATA lx TYPE REF TO cx_root.
  RAISE RESUMABLE EXCEPTION lx.`);
    expect(result.issues).to.deep.equal([]);
    expect(readReferences(result.top, "lx")).to.equal(1);
  });

  it("one read reference for RAISE SHORTDUMP", () => {
    const result = run(`
START-OF-SELECTION.
  DATA lx TYPE REF TO cx_root.
  RAISE SHORTDUMP lx.`);
    expect(result.issues).to.deep.equal([]);
    expect(readReferences(result.top, "lx")).to.equal(1);
  });

  it("an unknown exception object is reported once", () => {
    const result = run(`
START-OF-SELECTION.
  RAISE EXCEPTION lx_unknown.`);
    expect(result.issues.length).to.equal(1, result.issues.join(" | "));
  });

});
