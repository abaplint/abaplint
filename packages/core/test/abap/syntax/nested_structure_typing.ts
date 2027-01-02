import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
       END OF ty_s.
TYPES: BEGIN OF ty_n,
         x TYPE ty_s,
       END OF ty_n.
TYPES BEGIN OF ty_g.
INCLUDE TYPE ty_s AS g.
TYPES END OF ty_g.
DATA s TYPE ty_s.
DATA n TYPE ty_n.
DATA g TYPE ty_g.
DATA ts TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA tn TYPE STANDARD TABLE OF ty_n WITH EMPTY KEY.
DATA tg TYPE STANDARD TABLE OF ty_g WITH EMPTY KEY.
DATA r TYPE REF TO ty_s.
FIELD-SYMBOLS <s> TYPE ty_s.
FIELD-SYMBOLS <n> TYPE ty_n.
FIELD-SYMBOLS <g> TYPE ty_g.

START-OF-SELECTION.
  `;

function run(abap: string): string[] {
  return runProgram(definitions + abap).map(i => i.getMessage());
}

describe("syntax, structures that nest the same fields differently", () => {

  const fine = [
    "ASSIGN g TO <s>.",
    "ASSIGN g-g TO <s>.",
    "ASSIGN s TO <g>.",
    "ASSIGN n-x TO <s>.",
    "ASSIGN n-x TO <g>.",
    "ASSIGN n TO <s> CASTING.",
    "LOOP AT tg ASSIGNING <s>. ENDLOOP.",
    "LOOP AT ts ASSIGNING <g>. ENDLOOP.",
    "READ TABLE tg ASSIGNING <s> INDEX 1.",
    "r = REF #( n-x ).",
    "s = EXACT #( g ).",
    "s = n.",
  ];
  for (const abap of fine) {
    it(abap + " is fine", () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const incompatible = [
    "ASSIGN n TO <s>.",
    "ASSIGN n TO <g>.",
    "ASSIGN s TO <n>.",
    "ASSIGN g TO <n>.",
    "LOOP AT tn ASSIGNING <s>. ENDLOOP.",
    "LOOP AT ts ASSIGNING <n>. ENDLOOP.",
    "READ TABLE tn ASSIGNING <s> INDEX 1.",
    "r = REF #( n ).",
    "GET REFERENCE OF n INTO r.",
    "LOOP AT tn REFERENCE INTO r. ENDLOOP.",
  ];
  for (const abap of incompatible) {
    it(abap + " gives an error", () => {
      const messages = run(abap);
      expect(messages.length).to.equal(1);
      expect(messages[0]).to.contain("does not fit the type");
    });
  }

});
