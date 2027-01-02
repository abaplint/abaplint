import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const program = (body: string): string => `
REPORT zcompare_in.
TYPES ty_r TYPE RANGE OF i.
DATA i TYPE i.
DATA s TYPE string.
DATA c TYPE c LENGTH 4.
DATA r TYPE RANGE OF i.
DATA rs TYPE RANGE OF string.
DATA rn TYPE RANGE OF n.
DATA rd TYPE RANGE OF d.
DATA rp TYPE RANGE OF p.
DATA rf TYPE RANGE OF f.
DATA rx TYPE RANGE OF xstring.
DATA rh TYPE RANGE OF i WITH HEADER LINE.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA: BEGIN OF names, a TYPE c LENGTH 1, b TYPE c LENGTH 2, d TYPE i, e TYPE i, END OF names.
DATA: BEGIN OF two, sign TYPE c LENGTH 1, low TYPE i, END OF two.
DATA: BEGIN OF five, sign TYPE c LENGTH 1, option TYPE c LENGTH 2, low TYPE i, high TYPE i, more TYPE i, END OF five.
DATA: BEGIN OF order, option TYPE c LENGTH 2, sign TYPE c LENGTH 1, low TYPE i, high TYPE i, END OF order.
DATA: BEGIN OF wide, sign TYPE c LENGTH 2, option TYPE c LENGTH 2, low TYPE i, high TYPE i, END OF wide.
DATA: BEGIN OF unlike, sign TYPE c LENGTH 1, option TYPE c LENGTH 2, low TYPE i, high TYPE string, END OF unlike.
DATA tab_names LIKE STANDARD TABLE OF names.
DATA tab_two LIKE STANDARD TABLE OF two.
DATA tab_five LIKE STANDARD TABLE OF five.
DATA tab_order LIKE STANDARD TABLE OF order.
DATA tab_wide LIKE STANDARD TABLE OF wide.
DATA tab_unlike LIKE STANDARD TABLE OF unlike.
FIELD-SYMBOLS <any_table> TYPE ANY TABLE.
FIELD-SYMBOLS <std_table> TYPE STANDARD TABLE.
SELECT-OPTIONS so FOR i.
START-OF-SELECTION.
${body}`;

const issuesOf = (body: string) => runProgram(program(body)).map(i => i.getMessage());

describe("syntax.ts, the operand of IN", () => {

  const notTable = [
    ["i IN c", "C"],
    ["i IN two", "TWO"],
    ["i IN s", "S"],
  ];
  for (const [condition, name] of notTable) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([`"${name}" is not an internal table, IN expects a ranges table`]);
    });
  }

  const notRanges = [
    ["i IN itab", "ITAB"],
    ["i IN tab_two", "TAB_TWO"],
    ["i IN tab_five", "TAB_FIVE"],
    ["i IN tab_order", "TAB_ORDER"],
    ["i IN tab_wide", "TAB_WIDE"],
    ["i IN tab_unlike", "TAB_UNLIKE"],
    ["i NOT IN itab", "ITAB"],
  ];
  for (const [condition, name] of notRanges) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([`"${name}" has no line type of a ranges table`]);
    });
  }

  it("error, i IN ( r )", () => {
    expect(issuesOf(`IF i IN ( r ).\nENDIF.`)).to.deep.equal(["The operand of IN cannot be in parentheses"]);
  });

  const inferred = [
    ["i IN VALUE #( )", "VALUE"],
    ["i IN CONV #( r )", "CONV"],
  ];
  for (const [condition, operator] of inferred) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([`No type can be derived for ${operator} #( ) as the operand of IN`]);
    });
  }

  const arithmetic = [
    "i + 1 IN rs",
    "i + 1 IN rn",
    "i + 1 IN rd",
    "i + 1 IN rx",
    "- i IN rs",
  ];
  for (const condition of arithmetic) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal(["Arithmetic expression cannot be compared with a ranges table of a non-numeric type"]);
    });
  }

  const ok = [
    "i IN r",
    "i NOT IN r",
    "i IN tab_names",
    "i + 1 IN r",
    "i + 1 IN rp",
    "i + 1 IN rf",
    "( i + 1 ) IN rp",
    "( i ) IN r",
    "strlen( s ) IN r",
    "strlen( s ) IN rs",
    "c IN rs",
    "i IN rs",
    "i IN rh",
    "i IN rh[]",
    "i IN so",
    "i IN <any_table>",
    "i IN <std_table>",
    "i IN VALUE ty_r( )",
    "i IN CONV ty_r( r )",
  ];
  for (const condition of ok) {
    it("ok, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([]);
    });
  }

  it("error, CHECK with IN", () => {
    expect(issuesOf(`CHECK i IN itab.`)).to.deep.equal([`"ITAB" has no line type of a ranges table`]);
  });

});
