import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ty_chars,
         a TYPE c LENGTH 4,
         b TYPE n LENGTH 4,
       END OF ty_chars.
DATA chars TYPE ty_chars.
DATA: BEGIN OF bytes, a TYPE x LENGTH 4, b TYPE x LENGTH 2, END OF bytes.
DATA: BEGIN OF mix, a TYPE c LENGTH 4, i TYPE i, END OF mix.
DATA: BEGIN OF deep, a TYPE c LENGTH 4, s TYPE string, END OF deep.
DATA: BEGIN OF nest, a TYPE c LENGTH 4, BEGIN OF sub, n TYPE n LENGTH 2, d TYPE d, t TYPE t, END OF sub, END OF nest.
DATA tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA ref TYPE REF TO string.
DATA obj TYPE REF TO object.
DATA field TYPE c LENGTH 20.
DATA text TYPE string.
DATA len TYPE i.
FIELD-SYMBOLS <st> TYPE ty_chars.
FIELD-SYMBOLS <seq> TYPE csequence.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <p> TYPE p.
FIELD-SYMBOLS <xs> TYPE xsequence.
FIELD-SYMBOLS <num> TYPE numeric.
FIELD-SYMBOLS <cl> TYPE clike.
FIELD-SYMBOLS <s> TYPE simple.
FIELD-SYMBOLS <d> TYPE data.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

// a flat structure with only character-like components stands for a field of type c in most character-like operand
// positions, but an operand of a string expression and a field symbol typed csequence, xsequence, numeric, or c, n,
// x or p without a length take elementary data objects only
describe("syntax.ts, a structure as operand of && and assigned to an elementary generic field symbol", () => {
  const valid = [
    `len = strlen( chars ).`,
    `len = numofchar( chars ).`,
    `text = chars.`,
    `text = chars-a && field.`,
    `text = field && chars-b && 'x'.`,
    `ASSIGN chars TO <cl>.`,
    `ASSIGN chars TO <s>.`,
    `ASSIGN chars TO <d>.`,
    `ASSIGN chars TO <st>.`,
    `ASSIGN chars-a TO <c>.`,
    `ASSIGN chars-a TO <seq>.`,
    `ASSIGN chars-b TO <n>.`,
    `CONCATENATE chars field INTO text.`,
    `CONDENSE chars.`,
    `FIND 'A' IN chars.`,
    `IF chars CO 'AB'. ENDIF.`,
    `IF chars CP 'A*'. ENDIF.`,
    `SPLIT chars AT ' ' INTO field text.`,
    `text = 'a' && ref->*.`,
    `ASSIGN nest TO <cl>.`,
    `ASSIGN nest TO <s>.`,
    `ASSIGN mix TO <d>.`,
    `ASSIGN deep TO <d>.`,
  ];
  for (const code of valid) {
    it("ok, " + code, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  const invalid = [
    `text = chars && field.`,
    `text = field && chars.`,
    `text = field && 'x' && chars.`,
    `text = 'x' && <st>.`,
    `text = mix && 'x'.`,
    `text = CONV ty_chars( field ) && 'x'.`,
    `ASSIGN chars TO <seq>.`,
    `ASSIGN chars TO <c>.`,
    `ASSIGN chars TO <n>.`,
    `ASSIGN chars TO <x>.`,
    `ASSIGN chars TO <xs>.`,
    `ASSIGN chars TO <num>.`,
    `ASSIGN bytes TO <x>.`,
    `ASSIGN bytes TO <p>.`,
    `ASSIGN <st> TO <seq>.`,
    `len = xstrlen( chars ).`,
    `len = xstrlen( bytes ).`,
    `text = tab && 'a'.`,
    `text = 'a' && ref.`,
    `text = obj && 'a'.`,
    `ASSIGN mix TO <cl>.`,
    `ASSIGN mix TO <s>.`,
    `ASSIGN deep TO <cl>.`,
    `ASSIGN deep TO <s>.`,
  ];
  for (const code of invalid) {
    it("error, " + code, () => {
      expect(messages(code).length).to.equal(1);
    });
  }
});
