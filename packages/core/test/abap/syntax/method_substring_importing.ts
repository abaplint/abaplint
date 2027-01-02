import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const types = ["c3", "c10", "n3", "n8", "x2", "d", "t", "string", "xstring", "i", "c", "n", "x", "clike", "csequence", "xsequence",
  "simple", "any", "data", "s3"];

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
    CLASS-EVENTS changed EXPORTING VALUE(p) TYPE c3.
    METHODS constructor IMPORTING p TYPE c3.
    CLASS-METHODS raise.
    CLASS-METHODS change_xstring CHANGING p TYPE xstring.
    CLASS-METHODS change_string CHANGING p TYPE string.
${types.map(t => `    CLASS-METHODS ref_${t} IMPORTING p TYPE ${t}.
    CLASS-METHODS val_${t} IMPORTING VALUE(p) TYPE ${t}.`).join("\n")}
ENDCLASS.

CONSTANTS two TYPE i VALUE 2.
CONSTANTS three TYPE i VALUE 3.
CONSTANTS const TYPE c10 VALUE 'ABCDEFGHIJ'.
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
DATA obj TYPE REF TO lcl.
DATA tab TYPE STANDARD TABLE OF c10 WITH HEADER LINE.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <c10> TYPE c10.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <cseq> TYPE csequence.
FIELD-SYMBOLS <xseq> TYPE xsequence.
`;

function program(event: string, abap: string): string {
  return setup + `
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD raise.
    ${event}
  ENDMETHOD.
  METHOD change_xstring.
  ENDMETHOD.
  METHOD change_string.
  ENDMETHOD.
${types.map(t => `  METHOD ref_${t}.
  ENDMETHOD.
  METHOD val_${t}.
  ENDMETHOD.`).join("\n")}
ENDCLASS.

START-OF-SELECTION.
` + abap;
}

function run(abap: string, event = ""): string[] {
  return runProgram(program(event, abap)).map(i => i.getMessage());
}

describe("syntax, substring passed to an IMPORTING parameter of a method", () => {

  // [type of the parameter, actual parameters]
  const ok: [string, string[]][] = [
    ["c3", ["txt+2(3)", "txt+off(3)", "txt+7", "txt+7(*)", "txt+two(three)", "txt+2(len)", "txt+off(len)", "txt+off", "txt+off(*)",
      "txt(len)", "lcl=>attr+1(3)", "ref->*+1(3)", "tab+1(3)", "tab+1(len)", "mix(3)", "mix+1(3)", "mix(len)", "mix-a+1(3)",
      "flat(len)", "<c>+1(3)", "<c>(len)", "<c10>+2(3)", "<c10>+7", "<c10>+2(len)", "<c10>+off", "<any>(3)", "<cseq>+1(3)",
      "const+1(3)", "const+1(len)"]],
    ["c10", ["txt(*)", "txt+0(10)", "txt+2(len)", "txt+off", "mix+0(10)", "<c>+1(3)", "<c10>(*)", "<cseq>+1(3)", "<cseq>(len)", "const+1(len)"]],
    ["n3", ["num+1(3)", "num+5", "num+1(len)", "dat+4(3)", "dat+5", "dat+off", "dat+4(len)", "tim(3)", "tim(len)", "<n>(3)", "<n>(len)"]],
    ["n8", ["num(*)", "num+1(len)", "dat+off(8)", "<n>(3)"]],
    ["x2", ["hex+1(2)", "hex+4", "hex+1(len)", "<x>(2)", "<x>+1(len)", "<xseq>+1(2)", "<xseq>+1(3)"]],
    ["d", ["dat(8)", "dat(*)", "dat+0"]],
    ["t", ["tim(6)", "tim(*)"]],
    ["string", ["<cseq>+1(3)", "<cseq>(len)"]],
    ["xstring", ["<xseq>+1(2)", "<xseq>(len)"]],
    ["c", ["txt+2(3)", "txt+2(len)", "flat(2)", "flat+1", "mix(3)", "<cseq>(len)"]],
    ["n", ["num+1(3)", "num+1(len)", "dat+4(3)"]],
    ["x", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["clike", ["txt+2(3)", "num+1(3)", "dat+4(3)", "dat(8)", "flat(2)", "flat(3)", "<cseq>(len)"]],
    ["csequence", ["txt+2(3)", "txt+2(len)", "mix(3)", "flat(2)", "<cseq>(len)"]],
    ["xsequence", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["simple", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)", "tab+1(3)"]],
    ["any", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["data", ["txt+2(3)", "num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["s3", ["flat(3)", "flat(*)"]],
  ];
  const error: [string, string[]][] = [
    ["c3", ["txt+2(4)", "txt(*)", "txt+0", "txt+two(two)", "num+1(3)", "num+1(len)", "hex+1(2)", "dat+4(3)", "dat+4(len)", "tim(3)",
      "mix+0(10)", "flat(2)", "flat+1", "<n>(3)", "<x>(2)", "<c10>(*)", "<xseq>+1(2)"]],
    ["c10", ["txt+2(4)", "txt+off(3)", "txt+7", "txt+7(*)", "tab+1(3)", "mix(3)", "<c10>+2(3)", "<c10>+7", "ref->*+1(3)",
      "lcl=>attr+1(3)", "const+1(3)"]],
    ["n3", ["txt+2(3)", "txt+2(len)", "num+1(4)", "dat+4(2)", "hex+1(2)", "<c>(3)", "<cseq>(len)"]],
    ["n8", ["num+1(3)", "dat+5"]],
    ["x2", ["hex+1(3)", "hex+1", "txt+2(3)", "txt+2(len)", "num+1(3)"]],
    ["d", ["dat+4(3)", "dat+off(8)", "dat+0(len)", "txt+2(8)", "num(*)"]],
    ["t", ["tim(3)", "txt+2(6)"]],
    ["string", ["txt+2(3)", "txt+2(len)", "num+1(3)", "tab+1(3)", "<c>(len)"]],
    ["xstring", ["hex+1(2)", "hex+1(len)", "<x>(2)", "txt+2(3)"]],
    ["i", ["txt+2(3)", "num+1(3)", "hex+1(2)", "<cseq>(len)"]],
    ["c", ["num+1(3)", "hex+1(2)", "dat+4(3)"]],
    ["n", ["txt+2(3)", "hex+1(2)"]],
    ["x", ["txt+2(3)", "num+1(3)"]],
    ["clike", ["hex+1(2)", "hex+1(len)", "<xseq>+1(2)"]],
    ["csequence", ["num+1(3)", "dat+4(3)", "hex+1(2)"]],
    ["xsequence", ["txt+2(3)", "num+1(3)", "<cseq>(len)"]],
    ["s3", ["txt+2(3)", "flat(2)", "flat(len)"]],
  ];

  const calls = (type: string, actual: string) => [
    `lcl=>ref_${type}( ${actual} ).`,
    `lcl=>val_${type}( p = ${actual} ).`,
  ];

  for (const [type, actuals] of ok) {
    it(`ok, ${type}`, () => {
      expect(run(actuals.flatMap(a => calls(type, a)).join("\n"))).to.deep.equal([]);
    });
  }

  for (const [type, actuals] of error) {
    it(`error, ${type}`, () => {
      const unexpected = actuals.flatMap(a => calls(type, a)).filter(c => {
        const messages = run(c);
        return messages.length !== 1 || messages[0].startsWith("Method parameter type not compatible") === false;
      });
      expect(unexpected).to.deep.equal([]);
    });
  }

  const forms = [
    "CALL METHOD lcl=>ref_c3 EXPORTING p = @.",
    "lcl=>ref_c3( EXPORTING p = @ ).",
    "obj = NEW lcl( @ ).",
    "obj = NEW lcl( p = @ ).",
    "CREATE OBJECT obj EXPORTING p = @.",
  ];
  for (const form of forms) {
    it("other calls, " + form, () => {
      expect(run(form.replace("@", "txt+2(len)"))).to.deep.equal([]);
      expect(run(form.replace("@", "<c10>+2(3)"))).to.deep.equal([]);
      expect(run(form.replace("@", "<c10>+2(4)")).length).to.equal(1);
      expect(run(form.replace("@", "num+1(3)")).length).to.equal(1);
    });
  }

  it("RAISE EVENT", () => {
    expect(run("", "RAISE EVENT changed EXPORTING p = txt+2(len).")).to.deep.equal([]);
    expect(run("", "RAISE EVENT changed EXPORTING p = <c10>+2(3).")).to.deep.equal([]);
    expect(run("", "RAISE EVENT changed EXPORTING p = <c10>+2(4).").length).to.equal(1);
    expect(run("", "RAISE EVENT changed EXPORTING p = num+1(3).").length).to.equal(1);
  });

  it("an offset outside of the field gives one issue", () => {
    expect(run("lcl=>ref_c3( txt+20(3) ).")).to.deep.equal(["Offset 20 is outside the field of length 10"]);
  });

  it("CHANGING, a field symbol typed xsequence or csequence can be a string", () => {
    expect(run("lcl=>change_xstring( CHANGING p = <xseq>+1(2) ).")).to.deep.equal([]);
    expect(run("lcl=>change_string( CHANGING p = <cseq>+1(2) ).")).to.deep.equal([]);
    expect(run("lcl=>change_xstring( CHANGING p = <x>+1(2) ).").length).to.equal(1);
    expect(run("lcl=>change_string( CHANGING p = <c>+1(2) ).").length).to.equal(1);
  });

});
