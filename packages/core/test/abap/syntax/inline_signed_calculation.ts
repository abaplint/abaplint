import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
DATA i TYPE i.
DATA i8 TYPE int8.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA d TYPE d.
DATA t TYPE t.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
`;

function typeOf(code: string, name: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name)?.getType().toABAP();
}

describe("syntax.ts, inline declaration from a signed or parenthesised calculation", () => {
  const packed = "p LENGTH 8 DECIMALS 0";

  const types: {code: string, type: string}[] = [
    {code: `- p`, type: packed},
    {code: `+ p`, type: packed},
    {code: `- - p`, type: packed},
    {code: `( p + 1 )`, type: packed},
    {code: `( p * p )`, type: packed},
    {code: `- ( p + 1 )`, type: packed},
    {code: `( ( p + 1 ) )`, type: packed},
    {code: `( - p )`, type: packed},
    {code: `+ d`, type: "i"},
    {code: `- t`, type: "i"},
    {code: `+ x`, type: "i"},
    {code: `- xs`, type: "i"},
    {code: `( d + 0 )`, type: "i"},
    {code: `- ( d + 0 )`, type: "i"},
    {code: `( - d )`, type: "i"},
    // the sign and the parentheses keep the other calculation types
    {code: `- i`, type: "i"},
    {code: `- i8`, type: "int8"},
    {code: `- f`, type: "f"},
    {code: `- d16`, type: "decfloat16"},
    {code: `( i + 1 )`, type: "i"},
    {code: `- ( f + 1 )`, type: "f"},
    // already typed by the calculation type without the sign or the parentheses
    {code: `p * 1`, type: packed},
    {code: `d + 0`, type: "i"},
    // not a calculation
    {code: `p`, type: "p LENGTH 8 DECIMALS 2"},
    {code: `d`, type: "d"},
  ];

  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      const code = `DATA(y) = ${t.code}.`;
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
      expect(typeOf(code, "y")).to.equal(t.type);
    });
  }

  const valid = [
    `d = - d.`,
    `t = + t.`,
    `x = - x.`,
    `p = - ( p + 1 ).`,
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
