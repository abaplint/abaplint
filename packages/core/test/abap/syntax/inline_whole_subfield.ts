import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
DATA d TYPE d.
DATA t TYPE t.
DATA n TYPE n LENGTH 4.
`;

function typeOf(code: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable("result")?.getType().toABAP();
}

describe("syntax.ts, inline declaration from a subfield of a date, a time or a numeric text", () => {
  const types: {code: string, type: string}[] = [
    // the whole field is the field itself
    {code: `d+0(8)`, type: "d"},
    {code: `d(8)`, type: "d"},
    {code: `d+0`, type: "d"},
    {code: `d(*)`, type: "d"},
    {code: `t+0(6)`, type: "t"},
    {code: `t(6)`, type: "t"},
    {code: `n+0(4)`, type: "n LENGTH 4"},
    // a part of it is a numeric text
    {code: `d+0(4)`, type: "n LENGTH 4"},
    {code: `d+4(4)`, type: "n LENGTH 4"},
    {code: `d+4`, type: "n LENGTH 4"},
    {code: `t(2)`, type: "n LENGTH 2"},
    {code: `t+2`, type: "n LENGTH 4"},
    {code: `n+1(2)`, type: "n LENGTH 2"},
  ];

  for (const t of types) {
    it(`DATA(result) = ${t.code}.`, () => {
      expect(typeOf(`DATA(result) = ${t.code}.`)).to.equal(t.type);
    });
  }
});
