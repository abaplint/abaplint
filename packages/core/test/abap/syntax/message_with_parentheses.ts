import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

function issues(abap: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zrepro.prog.abap", abap)).parse();
  return reg.findIssues().filter(i => ["check_syntax", "parser_error"].includes(i.getKey())).map(i => i.getMessage());
}

function readReferences(abap: string, name: string): number {
  const reg = new Registry().addFile(new MemoryFile("zrepro.prog.abap", abap)).parse();
  const spaghetti = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti;
  const count = (node: ISpaghettiScopeNode): number => node.getData().references
    .filter(r => r.referenceType === ReferenceType.DataReadReference && r.position.getName().toLowerCase() === name).length
    + node.getChildren().reduce((sum, c) => sum + count(c), 0);
  return count(spaghetti.getTop());
}

describe("syntax.ts, MESSAGE WITH operand in parentheses", () => {
  const valid = [
    `MESSAGE e372(k9) WITH (lv_filename) '128'.`,
    `MESSAGE e372(k9) WITH lv_filename (lv_filename).`,
    `MESSAGE e372(k9) WITH (lv_filename) INTO DATA(lv_msg).`,
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      const abap = `REPORT zrepro.\nDATA lv_filename TYPE string.\n` + code;
      expect(issues(abap)).to.deep.equal([]);
    });
  }

  it("the operand is read", () => {
    const abap = `REPORT zrepro.\nDATA lv_filename TYPE string.\nMESSAGE e372(k9) WITH (lv_filename) '128'.`;
    expect(readReferences(abap, "lv_filename")).to.equal(1);
  });

  it("error, the operand is not found", () => {
    const abap = `REPORT zrepro.\nMESSAGE e372(k9) WITH (lv_nonexisting) '128'.`;
    expect(issues(abap)).to.deep.equal([`"lv_nonexisting" not found, findTop`]);
  });
});
