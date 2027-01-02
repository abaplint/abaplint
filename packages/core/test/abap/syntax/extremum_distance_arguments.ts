import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const program = (body: string): string => `
TYPES: BEGIN OF ty,
         field TYPE c LENGTH 1,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA c TYPE c LENGTH 10.
DATA s TYPE string.
DATA r TYPE string.
DATA x TYPE x LENGTH 2.
DATA i TYPE i.
DATA u TYPE utclong.
${body}`;

const issuesOf = (body: string) => runProgram(program(body)).map(i => i.getMessage());

describe("syntax.ts, arguments of cmax( ), cmin( ) and distance( )", () => {

  for (const body of [
    "r = cmax( val1 = c val2 = c val3 = c val4 = c val5 = c val6 = c val7 = c val8 = c ).",
    "r = cmin( val1 = c val2 = c val3 = c val4 = c val5 = c val6 = c val7 = c val8 = c val9 = c ).",
    "i = distance( val1 = s val2 = c max = 1 ).",
    "i = distance( val1 = s val2 = c max = i + 1 ).",
    "r = cmax( val1 = CONV i( c ) val2 = s ).",
    "r = cmin( val1 = s val2 = CONV xstring( x ) ).",
    "r = cmin( val1 = s val2 = CONV f( 1 ) ).",
    "r = cmin( val1 = s val2 = CONV utclong( u ) ).",
    "r = cmin( val1 = s val2 = VALUE i( ) ).",
    "r = cmin( val1 = s val2 = EXACT i( 1 ) ).",
    "r = cmin( val1 = s val2 = COND i( WHEN i = 1 THEN 1 ) ).",
    "r = cmin( val1 = s val2 = COND #( WHEN i = 1 THEN i ) ).",
    "r = cmin( val1 = s val2 = SWITCH #( i WHEN 1 THEN i ) ).",
    "r = cmin( val1 = s val2 = REDUCE i( INIT n = 0 FOR k = 1 UNTIL k > 2 NEXT n = n + k ) )."]) {

    it("ok, " + body, () => {
      expect(issuesOf(body)).to.deep.equal([]);
    });
  }

  for (const [body, parameter] of [
    ["r = cmax( val1 = i val2 = s ).", "VAL1"],
    ["r = cmin( val1 = s val2 = x ).", "VAL2"],
    ["r = cmin( val1 = s val2 = VALUE ty_tab( ) ).", "VAL2"],
    ["i = distance( val1 = CONV i( c ) val2 = s ).", "VAL1"]]) {

    it("error, " + body, () => {
      expect(issuesOf(body)).to.deep.equal([`Method parameter type not compatible, ${parameter}`]);
    });
  }

  it("error, cmax( ) with val10", () => {
    expect(issuesOf("r = cmax( val1 = s val2 = s val10 = s ).")).to.deep.equal(
      [`Method importing parameter "VAL10" does not exist`]);
  });

});
