import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const types = ["c3", "c10", "n3", "n8", "x2", "d", "t", "string", "c", "n", "x", "clike", "csequence", "xsequence", "simple", "any", "data", "s3"];

const setup = `
TYPES c3 TYPE c LENGTH 3.
TYPES c10 TYPE c LENGTH 10.
TYPES n3 TYPE n LENGTH 3.
TYPES n8 TYPE n LENGTH 8.
TYPES x2 TYPE x LENGTH 2.
TYPES: BEGIN OF s3, a TYPE c LENGTH 1, b TYPE c LENGTH 2, END OF s3.
TYPES: BEGIN OF mixed, a TYPE c LENGTH 5, b TYPE n LENGTH 5, i TYPE i, END OF mixed.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA attr TYPE c10.
${types.map(t => `    CLASS-METHODS change_${t} CHANGING p TYPE ${t}.
    CLASS-METHODS fill_${t} EXPORTING p TYPE ${t}.`).join("\n")}
    CLASS-METHODS get RETURNING VALUE(p) TYPE c10.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
${types.map(t => `  METHOD change_${t}.
  ENDMETHOD.
  METHOD fill_${t}.
  ENDMETHOD.`).join("\n")}
  METHOD get.
  ENDMETHOD.
ENDCLASS.

CONSTANTS two TYPE i VALUE 2.
CONSTANTS three TYPE i VALUE 3.
DATA off TYPE i.
DATA len TYPE i.
DATA txt TYPE c LENGTH 10.
DATA num TYPE n LENGTH 8.
DATA hex TYPE x LENGTH 6.
DATA dat TYPE d.
DATA tim TYPE t.
DATA flat TYPE s3.
DATA mix TYPE mixed.
DATA ref TYPE REF TO c10.
DATA tab TYPE STANDARD TABLE OF c10 WITH HEADER LINE.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <c10> TYPE c10.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <xseq> TYPE xsequence.

START-OF-SELECTION.
`;

function run(abap: string) {
  return runProgram(setup + abap).map(i => i.getMessage());
}

describe("syntax, substring passed to an EXPORTING or CHANGING parameter of a method", () => {

  // [type of the parameter, actual parameters]
  const ok: [string, string[]][] = [
    ["c3", ["txt+2(3)", "txt+off(3)", "txt(3)", "txt+7", "txt+7(*)", "txt+two(three)", "txt+2(len)", "txt+off(len)", "txt+off",
      "txt(len)", "lcl=>attr+1(3)", "ref->*+1(3)", "tab+1(3)", "mix(3)", "mix+1(3)", "mix(len)", "mix-a+1(3)", "flat(len)",
      "<c>+1(3)", "<c>(len)", "<c10>+2(3)", "<c10>+7", "<c10>+2(len)", "<any>(3)"]],
    ["c10", ["txt(*)", "txt+0(10)", "txt+2(len)", "txt+off", "mix+0(10)", "<c>+1(3)", "<c10>(*)"]],
    ["n3", ["num+1(3)", "num+5", "num+1(len)", "dat+4(3)", "dat+5", "dat+off", "dat+4(len)", "tim(3)", "<n>(3)", "<n>(len)"]],
    ["n8", ["num(*)", "num+1(len)", "dat+off(8)", "<n>(3)"]],
    ["x2", ["hex+1(2)", "hex+4", "hex+1(len)", "<xseq>+1(2)"]],
    ["d", ["dat(8)", "dat(*)", "dat+0"]],
    ["t", ["tim(6)", "tim(*)"]],
    ["c", ["txt+2(3)", "txt+2(len)", "flat(2)", "flat+1", "mix(3)"]],
    ["n", ["num+1(3)", "num+1(len)", "dat+4(3)"]],
    ["x", ["hex+1(2)", "hex+1(len)"]],
    ["clike", ["txt+2(3)", "num+1(3)", "dat+4(3)", "dat(8)", "flat(2)", "flat(3)"]],
    ["csequence", ["txt+2(3)", "txt+2(len)", "mix(3)"]],
    ["xsequence", ["hex+1(2)", "hex+1(len)"]],
    ["simple", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["any", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["data", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["s3", ["flat(3)", "flat(*)"]],
  ];
  const error: [string, string[]][] = [
    ["c3", ["txt+2(4)", "txt(*)", "txt+0", "txt+two(two)", "num+1(3)", "num+1(len)", "hex+1(2)", "dat+4(3)", "dat+4(len)", "tim(3)",
      "mix+0(10)", "flat(2)", "flat+1", "<n>(3)", "<c10>(*)", "<xseq>+1(2)"]],
    ["c10", ["txt+2(4)", "txt+off(3)", "txt+7", "txt+7(*)", "tab+1(3)", "mix(3)", "<c10>+2(3)", "ref->*+1(3)", "lcl=>attr+1(3)"]],
    ["n3", ["txt+2(3)", "txt+2(len)", "num+1(4)", "dat+4(2)", "hex+1(2)", "<c>(3)"]],
    ["n8", ["num+1(3)", "dat+5"]],
    ["x2", ["hex+1(3)", "hex+1", "txt+2(3)", "txt+2(len)", "num+1(3)"]],
    ["d", ["dat+4(3)", "dat+off(8)", "dat+0(len)", "txt+2(8)", "num(*)"]],
    ["t", ["tim(3)", "txt+2(6)"]],
    ["string", ["txt+2(3)", "txt+2(len)", "num+1(3)"]],
    ["c", ["num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["n", ["txt+2(3)", "hex+1(2)"]],
    ["x", ["txt+2(3)", "num+1(3)"]],
    ["clike", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["csequence", ["num+1(3)", "dat+4(3)", "hex+1(2)"]],
    ["xsequence", ["txt+2(3)", "num+1(3)"]],
    ["s3", ["txt+2(3)", "flat(2)", "flat(len)"]],
  ];

  const calls = (type: string, actual: string) => [
    `lcl=>change_${type}( CHANGING p = ${actual} ).`,
    `lcl=>fill_${type}( IMPORTING p = ${actual} ).`,
  ];

  for (const [type, actuals] of ok) {
    it(`ok, ${type}`, () => {
      expect(run(actuals.flatMap(a => calls(type, a)).join("\n"))).to.deep.equal([]);
    });
  }

  for (const [type, actuals] of error) {
    it(`error, ${type}`, () => {
      const silent = actuals.flatMap(a => calls(type, a)).filter(c => {
        const messages = run(c);
        return messages.length !== 1 || messages[0] !== "Method parameter type not compatible, P";
      });
      expect(silent).to.deep.equal([]);
    });
  }

  it("ok, CALL METHOD", () => {
    expect(run("CALL METHOD lcl=>change_c3 CHANGING p = txt+2(3).")).to.deep.equal([]);
  });

  it("error, CALL METHOD", () => {
    expect(run("CALL METHOD lcl=>change_c10 CHANGING p = txt+2(4).")).to.deep.equal(["Method parameter type not compatible, P"]);
  });

  it("ok, RECEIVING converts the value", () => {
    expect(run("lcl=>get( RECEIVING p = txt+2(3) ).")).to.deep.equal([]);
  });

});
