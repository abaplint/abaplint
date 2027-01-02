import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(abap: string): string[] {
  return runProgram(abap).map(i => i.getMessage());
}

// a flat structure with only character-like components, of type c, n, d and t, is handled like a field
// of type c in character-like operand positions and in conversions, except in string expressions and
// string functions with named arguments
describe("syntax.ts, flat purely character-like structures", () => {
  const types = `
TYPES: BEGIN OF ty_line,
         line TYPE c LENGTH 255,
       END OF ty_line.
TYPES: BEGIN OF ty_mixed,
         a TYPE n LENGTH 4,
         d TYPE d,
         t TYPE t,
         BEGIN OF sub,
           c TYPE c LENGTH 2,
         END OF sub,
       END OF ty_mixed.
TYPES: BEGIN OF ty_int,
         line TYPE c LENGTH 255,
         i    TYPE i,
       END OF ty_int.
TYPES: BEGIN OF ty_packed,
         line TYPE c LENGTH 255,
         p    TYPE p LENGTH 8 DECIMALS 2,
       END OF ty_packed.
TYPES: BEGIN OF ty_string,
         line TYPE c LENGTH 255,
         str  TYPE string,
       END OF ty_string.
DATA len TYPE i.`;

  it("STRLEN accepts a possibly character-like void component", () => {
    expect(run(`DATA: BEGIN OF ls, low LIKE bapi2045d1-lw_tol_lmt, s TYPE c, END OF ls.
DATA w TYPE i.
w = strlen( ls ) + 1.`)).to.deep.equal([]);
  });

  it("STRLEN rejects a known integer alongside a void component", () => {
    expect(run(`DATA: BEGIN OF ls, low LIKE bapi2045d1-lw_tol_lmt, n TYPE i, END OF ls.
DATA w TYPE i.
w = strlen( ls ).`)).to.have.length(1);
  });

  it("STRLEN of a structure declared with DATA BEGIN OF, c fields of different lengths", () => {
    expect(run(`
DATA: BEGIN OF st, a TYPE c LENGTH 10, b TYPE c LENGTH 5, END OF st.
DATA len TYPE i.
len = STRLEN( st ).`)).to.deep.equal([]);
  });

  it("error, STRLEN of a structure declared with DATA BEGIN OF, with an integer component", () => {
    expect(run(`
DATA: BEGIN OF st, a TYPE c LENGTH 10, i TYPE i, END OF st.
DATA len TYPE i.
len = STRLEN( st ).`)).to.have.length(1);
  });

  it("strlen of a flat character-like structure", () => {
    expect(run(`${types}
DATA ls TYPE ty_line.
len = strlen( ls ).`)).to.deep.equal([]);
  });

  it("strlen of a table header line, flat character-like row", () => {
    expect(run(`${types}
DATA lt TYPE STANDARD TABLE OF ty_line WITH HEADER LINE.
len = ( 2 - 1 ) * 255 + strlen( lt ).`)).to.deep.equal([]);
  });

  it("strlen of a LIKE LINE OF structure", () => {
    expect(run(`${types}
DATA lt_tab TYPE STANDARD TABLE OF ty_line WITH DEFAULT KEY.
DATA ls_row LIKE LINE OF lt_tab.
len = strlen( ls_row ).`)).to.deep.equal([]);
  });

  it("strlen, numofchar and charlen of a structure with n, d, t and a substructure", () => {
    expect(run(`${types}
DATA ls TYPE ty_mixed.
len = strlen( ls ).
len = numofchar( ls ).
len = charlen( ls ).`)).to.deep.equal([]);
  });

  it("error, strlen of a structure with an integer component", () => {
    expect(run(`${types}
DATA ls TYPE ty_int.
len = strlen( ls ).`)).to.have.length(1);
  });

  it("error, strlen of a structure with a packed component", () => {
    expect(run(`${types}
DATA ls TYPE ty_packed.
len = strlen( ls ).`)).to.have.length(1);
  });

  it("error, strlen of a deep structure", () => {
    expect(run(`${types}
DATA ls TYPE ty_string.
len = strlen( ls ).`)).to.have.length(1);
  });

  it("error, string function with a named argument, to_upper( val = ls )", () => {
    expect(run(`${types}
DATA ls TYPE ty_line.
DATA lv TYPE string.
lv = to_upper( val = ls ).`)).to.have.length(1);
  });

  it("APPEND an integer to a table of flat character-like rows", () => {
    expect(run(`
TYPES: BEGIN OF ty_day, day TYPE c, END OF ty_day.
DATA lt_days TYPE STANDARD TABLE OF ty_day WITH DEFAULT KEY.
APPEND 1 TO lt_days.`)).to.deep.equal([]);
  });

  it("assign an integer to a flat character-like structure", () => {
    expect(run(`${types}
DATA ls TYPE ty_mixed.
ls = 9030.`)).to.deep.equal([]);
  });

  it("assign an integer to a tabbed block", () => {
    expect(run(`
SELECTION-SCREEN BEGIN OF TABBED BLOCK tabbl FOR 10 LINES.
SELECTION-SCREEN END OF BLOCK tabbl.
tabbl = 9030.`)).to.deep.equal([]);
  });

  it("error, assign an integer to a structure with an integer component", () => {
    expect(run(`${types}
DATA ls TYPE ty_int.
ls = 9030.`)).to.have.length(1);
  });

  it("error, assign an integer to a deep structure", () => {
    expect(run(`${types}
DATA ls TYPE ty_string.
ls = 9030.`)).to.have.length(1);
  });

  it("assign x and xstring to a flat character-like structure", () => {
    expect(run(`${types}
DATA ls TYPE ty_mixed.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
ls = x.
ls = xs.
MOVE x TO ls.`)).to.deep.equal([]);
  });

  it("error, assign x to a structure with an integer component", () => {
    expect(run(`${types}
DATA ls TYPE ty_int.
DATA x TYPE x LENGTH 4.
ls = x.`)).to.have.length(1);
  });

  it("error, assign xstring to a deep structure", () => {
    expect(run(`${types}
DATA ls TYPE ty_string.
DATA xs TYPE xstring.
ls = xs.`)).to.have.length(1);
  });

  it("error, APPEND an integer to a table of rows with an integer component", () => {
    expect(run(`${types}
DATA lt TYPE STANDARD TABLE OF ty_int WITH DEFAULT KEY.
APPEND 1 TO lt.`)).to.have.length(1);
  });
});
