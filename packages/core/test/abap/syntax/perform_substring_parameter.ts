import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES c3 TYPE c LENGTH 3.
TYPES c10 TYPE c LENGTH 10.
TYPES n3 TYPE n LENGTH 3.
TYPES n8 TYPE n LENGTH 8.
TYPES x2 TYPE x LENGTH 2.
TYPES: BEGIN OF s3, a TYPE c LENGTH 1, b TYPE c LENGTH 2, END OF s3.
TYPES: BEGIN OF mixed, a TYPE c LENGTH 5, b TYPE n LENGTH 5, i TYPE i, END OF mixed.
TYPES: BEGIN OF sx, a TYPE x LENGTH 2, END OF sx.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA attr TYPE c10.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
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
DATA hexstruc TYPE sx.
DATA ref TYPE REF TO c10.
DATA tab TYPE STANDARD TABLE OF c10 WITH HEADER LINE.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <c10> TYPE c10.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <cseq> TYPE csequence.
FIELD-SYMBOLS <xseq> TYPE xsequence.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

function calls(typing: string, actual: string): string[] {
  const forms = ["USING p", "CHANGING p"];
  if (typing.startsWith("STRUCTURE") === false) {
    forms.push("USING VALUE(p)", "CHANGING VALUE(p)");
  }
  return forms.map(f => `PERFORM foo ${f.split(" ")[0]} ${actual}.\nFORM foo ${f} ${typing}.\nENDFORM.`);
}

const mismatch = "PERFORM parameter type not compatible, p";

describe("syntax, substring passed to PERFORM", () => {

  // [typing of the parameter, actual parameters]
  const ok: [string, string[]][] = [
    ["TYPE c3", ["txt+2(3)", "txt+off(3)", "txt+7(*)", "txt+two(three)", "txt+2(len)", "txt+off(len)", "txt(len)", "mix(3)",
      "mix+1(3)", "mix(len)", "flat(len)", "tab+1(3)", "tab+1(len)", "ref->*+1(3)", "lcl=>attr+1(3)", "<c>+1(3)", "<c>(len)",
      "<c10>+2(3)", "<c10>+2(len)", "<any>(3)", "<cseq>+1(3)", "<cseq>(len)"]],
    ["TYPE c10", ["txt+2(len)", "txt(*)", "txt+0(10)", "mix+0(10)", "tab+1(len)", "<c>+1(3)", "<c10>(*)", "<cseq>+1(3)"]],
    ["TYPE n3", ["num+1(3)", "num+1(len)", "dat+4(3)", "dat+4(len)", "tim(3)", "<n>(3)", "<n>(len)"]],
    ["TYPE n8", ["num(*)", "num+1(len)", "dat+off(8)", "<n>(3)"]],
    ["TYPE x2", ["hex+1(2)", "hex+1(len)", "<x>(2)", "<x>+1(len)", "<xseq>+1(2)"]],
    ["TYPE d", ["dat(8)", "dat(*)"]],
    ["TYPE t", ["tim(6)", "tim(*)"]],
    ["TYPE string", ["<cseq>+1(3)", "<cseq>(len)"]],
    ["TYPE xstring", ["<xseq>+1(2)", "<xseq>(len)"]],
    ["TYPE c", ["txt+2(3)", "txt+2(len)", "flat(2)", "mix(3)", "<cseq>(len)"]],
    ["TYPE n", ["num+1(3)", "num+1(len)", "dat+4(3)"]],
    ["TYPE x", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["TYPE clike", ["txt+2(3)", "num+1(3)", "dat+4(3)", "dat(8)", "flat(2)", "flat(3)", "<cseq>(len)"]],
    ["TYPE csequence", ["txt+2(3)", "txt+2(len)", "mix(3)", "flat(2)", "<cseq>(len)"]],
    ["TYPE xsequence", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["TYPE simple", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)", "tab+1(3)"]],
    ["TYPE any", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["", ["txt+2(3)", "txt+2(len)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["TYPE s3", ["flat(3)", "flat(*)"]],
    ["STRUCTURE flat", ["txt+2(3)", "txt+2(5)", "txt(*)", "txt(len)", "num+1(3)", "num+1(5)", "num(len)", "hex(len)", "dat+4(4)",
      "flat(3)", "flat(*)", "flat(len)", "mix(4)", "mix(len)", "<c>(2)", "<x>(2)", "<c10>(5)", "<cseq>(2)", "tab+1(3)"]],
    ["STRUCTURE hexstruc", ["txt(len)", "hex(len)", "<x>(2)", "<c>(2)"]],
    ["STRUCTURE mix", ["txt(len)", "mix(len)", "<c>(2)"]],
  ];
  const error: [string, string[]][] = [
    ["TYPE c3", ["txt+2(4)", "txt(*)", "txt+two(two)", "num+1(3)", "num+1(len)", "hex+1(2)", "dat+4(3)", "mix+0(10)", "flat(2)",
      "<n>(3)", "<x>(2)", "<c10>(*)", "<xseq>+1(2)"]],
    ["TYPE c10", ["txt+2(4)", "txt+off(3)", "txt+7(*)", "tab+1(3)", "mix(3)", "<c10>+2(3)", "ref->*+1(3)", "lcl=>attr+1(3)"]],
    ["TYPE n3", ["txt+2(3)", "txt+2(len)", "num+1(4)", "dat+4(2)", "hex+1(2)", "<c>(3)", "<cseq>(len)"]],
    ["TYPE n8", ["num+1(3)", "dat+4(3)"]],
    ["TYPE x2", ["hex+1(3)", "txt+2(3)", "txt+2(len)", "num+1(3)"]],
    ["TYPE d", ["dat+4(3)", "dat+off(8)", "txt+2(8)", "num(*)"]],
    ["TYPE t", ["tim(3)", "txt+2(6)"]],
    ["TYPE string", ["txt+2(3)", "txt+2(len)", "num+1(3)", "tab+1(3)", "<c>(len)"]],
    ["TYPE xstring", ["hex+1(2)", "hex+1(len)", "<x>(2)", "txt+2(3)"]],
    ["TYPE i", ["txt+2(3)", "num+1(3)", "hex+1(2)", "<cseq>(len)"]],
    ["TYPE c", ["num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["TYPE n", ["txt+2(3)", "hex+1(2)"]],
    ["TYPE x", ["txt+2(3)", "num+1(3)"]],
    ["TYPE clike", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["TYPE csequence", ["num+1(3)", "dat+4(3)", "hex+1(2)"]],
    ["TYPE xsequence", ["txt+2(3)", "num+1(3)", "<cseq>(len)"]],
    ["TYPE s3", ["txt+2(3)", "flat(2)", "flat(len)"]],
    ["STRUCTURE flat", ["txt+2(2)", "num+1(2)", "hex+1(3)", "hex(5)", "dat+4(2)", "flat(2)", "mix(2)", "<c10>(2)", "tab+1(2)"]],
    ["STRUCTURE hexstruc", ["hex+1(2)", "txt+2(5)"]],
    ["STRUCTURE mix", ["txt(*)", "mix(10)"]],
  ];

  for (const [typing, actuals] of ok) {
    it(`ok, ${typing || "no type"}`, () => {
      const unexpected = actuals.flatMap(a => calls(typing, a)).filter(c => run(c).length > 0);
      expect(unexpected).to.deep.equal([]);
    }).timeout(10000);
  }

  for (const [typing, actuals] of error) {
    it(`error, ${typing}`, () => {
      const unexpected = actuals.flatMap(a => calls(typing, a)).filter(c => run(c).join() !== mismatch);
      expect(unexpected).to.deep.equal([]);
    }).timeout(10000);
  }

  // the parameters are compared after the whole program has been traversed
  it("constants and field symbols of the calling FORM", () => {
    const local = (actual: string, typing: string) => run(`
FORM caller.
  CONSTANTS four TYPE i VALUE 4.
  FIELD-SYMBOLS <local> TYPE c.
  PERFORM foo CHANGING ${actual}.
  PERFORM foo USING ${actual}.
ENDFORM.
FORM foo USING p ${typing}.
ENDFORM.`);
    expect(local("txt+two(four)", "TYPE c10")).to.deep.equal([mismatch, mismatch]);
    expect(local("txt+four(three)", "TYPE c3")).to.deep.equal([]);
    expect(local("<local>+1(3)", "TYPE c10")).to.deep.equal([]);
  });

  it("the parameters are compared by position over USING and CHANGING", () => {
    const form = "FORM foo USING a TYPE c3 CHANGING b TYPE n3.\nENDFORM.";
    expect(run("PERFORM foo USING txt+2(3) CHANGING num+1(3).\n" + form)).to.deep.equal([]);
    expect(run("PERFORM foo USING txt+2(3) num+1(len).\n" + form)).to.deep.equal([]);
    expect(run("PERFORM foo USING txt+2(3) CHANGING txt+2(3).\n" + form)).to.deep.equal(["PERFORM parameter type not compatible, b"]);
  });

  it("an offset outside of the field gives one issue", () => {
    expect(run("PERFORM foo CHANGING txt+20(3).\nFORM foo CHANGING p TYPE c3.\nENDFORM."))
      .to.deep.equal(["Offset 20 is outside the field of length 10"]);
  });

});
