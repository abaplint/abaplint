import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {getABAPObjects} from "../../get_abap";

function run(abap: string): string[] {
  const reg = new Registry();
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

const declarations = `
TYPES: BEGIN OF c4i, a TYPE c LENGTH 4, i TYPE i, END OF c4i.
DATA c TYPE c LENGTH 10.
DATA c1 TYPE c LENGTH 1.
DATA c2 TYPE c LENGTH 2.
DATA c3 TYPE c LENGTH 3.
DATA c4 TYPE c LENGTH 4.
DATA c6 TYPE c LENGTH 6.
DATA str TYPE string.
DATA i TYPE i.
DATA n4 TYPE n LENGTH 4.
DATA: BEGIN OF chars, a TYPE c LENGTH 4, b TYPE n LENGTH 4, END OF chars.
DATA: BEGIN OF mixed, a TYPE c LENGTH 4, b TYPE i, c TYPE c LENGTH 4, END OF mixed.
DATA: BEGIN OF number, a TYPE i, b TYPE c LENGTH 4, END OF number.
DATA: BEGIN OF deep, a TYPE c LENGTH 4, b TYPE string, END OF deep.
DATA s TYPE c4i.
DATA s2 TYPE c4i.
DATA: BEGIN OF with_void, a TYPE zvoided, b TYPE i, END OF with_void.
TYPES: BEGIN OF c2s, a TYPE c LENGTH 2, END OF c2s.
DATA BEGIN OF grouped.
INCLUDE TYPE c2s AS g.
DATA i TYPE i.
DATA END OF grouped.
START-OF-SELECTION.
  `;

// A structure and an elementary field, in a Unicode program: a deep structure does not fit an elementary
// field, a flat one which is not purely character-like only a field of type c which is not longer than
// its character-like initial part
describe("syntax.ts, structure and elementary field, assignment and comparison", () => {

  const errors = [
    "c = mixed.",
    "mixed = c.",
    "MOVE mixed TO c.",
    "str = number.",
    "number = c.",
    "number = 'a'.",
    "i = deep.",
    "deep = c.",
    "s = str.",
    "s = c6.",
    "c6 = s.",
    "str = s.",
    "s = n4.",
    "IF c = mixed. ENDIF.",
    "IF mixed = c. ENDIF.",
    "IF number <> str. ENDIF.",
    "IF i = deep. ENDIF.",
    "c4 = grouped.",
  ];
  for (const statement of errors) {
    it(`error, ${statement}`, () => {
      expect(run(declarations + statement).length).to.equal(1);
    });
  }

  const ok = [
    "c = chars.",
    "chars = c.",
    "mixed = c2.",
    "mixed = 'a'.",
    "s = c3.",
    "s = c4.",
    "c1 = s.",
    "c3 = s.",
    "c4 = s.",
    "c2 = grouped.",
    "c = with_void.",
    "with_void = str.",
    "IF chars = c. ENDIF.",
    "IF mixed = space. ENDIF.",
    "IF mixed = mixed. ENDIF.",
    "IF s = s2. ENDIF.",
    "IF s IS INITIAL. ENDIF.",
  ];
  for (const statement of ok) {
    it(`ok, ${statement}`, () => {
      expect(run(declarations + statement)).to.deep.equal([]);
    });
  }
});
