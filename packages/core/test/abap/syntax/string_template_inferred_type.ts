import {expect} from "chai";
import {runProgram} from "./syntax";

const declarations = `
DATA i TYPE i.
DATA n TYPE n LENGTH 5.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA r TYPE string.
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
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
