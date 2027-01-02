import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
DATA i TYPE i.
DATA n TYPE n LENGTH 5.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA r TYPE string.
TYPES: BEGIN OF ty_row, vbeln TYPE c LENGTH 10, END OF ty_row.
DATA it TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
`;

describe("syntax.ts, type of # in a string template", () => {
  const invalid: {code: string, keyword: string}[] = [
    {code: `r = |{ CONV #( n ) }|.`, keyword: "CONV"},
    {code: `r = |{ CONV #( i ) }|.`, keyword: "CONV"},
    {code: `r = |{ CONV #( r ) }|.`, keyword: "CONV"},
    {code: `r = |{ CONV #( 'a' ) }|.`, keyword: "CONV"},
    {code: `r = |{ conv #( n ) }|.`, keyword: "CONV"},
    {code: `r = |{ VALUE #( ) }|.`, keyword: "VALUE"},
    {code: `r = |{ CONV #( n ) WIDTH = 10 }|.`, keyword: "CONV"},
    {code: `r = |{ CONV #( i ) + 1 }|.`, keyword: "CONV"},
    {code: `r = |{ 1 + CONV #( i ) }|.`, keyword: "CONV"},
    {code: `r = |{ 1 + i + CONV #( i ) }|.`, keyword: "CONV"},
    {code: `r = |{ - CONV #( i ) }|.`, keyword: "CONV"},
    {code: `r = |{ CONV #( n ) && 'a' }|.`, keyword: "CONV"},
    {code: `r = |{ 'a' && CONV #( n ) }|.`, keyword: "CONV"},
    {code: `r = 'a' && |{ CONV #( n ) }|.`, keyword: "CONV"},
    {code: `DATA(z) = |{ CONV #( n ) }|.`, keyword: "CONV"},
    {code: `r = |{ VALUE #( n ) }|.`, keyword: "VALUE"},
    {code: `r = |{ VALUE #( r && it[ 1 ]-vbeln ) }|.`, keyword: "VALUE"},
  ];

  for (const t of invalid) {
    it(`${t.code} is an error`, () => {
      const issues = runProgram(declarations + t.code);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal(
        [`No type can be derived for "${t.keyword} #" in a string template`]);
    });
  }

  const valid = [
    `r = |{ CONV string( n ) }|.`,
    `r = |{ 1 + CONV i( n ) }|.`,
    `r = |{ EXACT #( n ) }|.`,
    `r = |{ COND #( WHEN i = 1 THEN n ) }|.`,
    `r = |{ SWITCH #( i WHEN 1 THEN n ) }|.`,
    `r = |{ REDUCE #( INIT x = 0 FOR y IN itab NEXT x = x + y ) }|.`,
    `r = CONV #( n ).`,
    // with a single table expression VALUE # takes the row type of the table, or of the chaining, when the
    // operand position gives no type, ABAP Keyword Documentation, "table_exp - Result", VALUE:
    // "If the # character is specified for type and the data type required in an operand position is known
    // uniquely and completely, the operand type is used. Otherwise the row type of the internal table or of
    // a chaining specified here is applied."
    `r = |{ VALUE #( it[ 1 ]-vbeln OPTIONAL ) ALPHA = IN }|.`,
    `r = |{ VALUE #( it[ 1 ]-vbeln ) } x|.`,
    `r = |{ VALUE #( it[ 1 ]-vbeln DEFAULT VALUE #( ) ) }|.`,
    `r = |{ VALUE #( it[ 1 ]-vbeln DEFAULT 'abc' ) }|.`,
    `r = |{ VALUE #( itab[ 1 ] OPTIONAL ) }|.`,
    `DATA(z) = |{ VALUE #( it[ 1 ]-vbeln OPTIONAL ) ALPHA = IN }|.`,
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }

  // the row type of a table expression without chaining is a structure, and an embedded expression
  // must have an elementary type, "String Templates - Embedded Expressions": "The data type of the
  // expression must be an elementary data type"
  it("VALUE # of a table expression with a structured row type is not character like", () => {
    const issues = runProgram(declarations + `r = |{ VALUE #( it[ 1 ] DEFAULT VALUE #( ) ) }|.`);
    expect(issues.map(issue => issue.getMessage())).to.deep.equal(["String template, not character like, StructureType"]);
  });
});
