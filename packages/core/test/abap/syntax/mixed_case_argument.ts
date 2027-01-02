import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const program = (body: string): string => `
REPORT zmixed_case.
DATA: c TYPE c LENGTH 10, n TYPE n LENGTH 4, d TYPE d, t TYPE t, s TYPE string, r TYPE string,
      x TYPE x LENGTH 2, i TYPE i.
CONSTANTS cs TYPE string VALUE 'A'.
START-OF-SELECTION.
${body}`;

const issuesOf = (body: string) => runProgram(program(body)).map(i => i.getMessage());

describe("syntax.ts, case of to_mixed( ) and from_mixed( )", () => {

  // a character-like data object of fixed length, of any length
  const valid = [
    "r = to_mixed( val = c case = c ).",
    "r = to_mixed( val = c case = n ).",
    "r = to_mixed( val = c case = d ).",
    "r = to_mixed( val = c case = t ).",
    "r = to_mixed( val = c case = 'a' ).",
    "r = to_mixed( val = c case = '1.5' ).",
    "r = to_mixed( val = c case = c+1(2) ).",
    "r = to_mixed( val = c case = sy-uname ).",
    "r = to_mixed( val = c case = text-001 ).",
    "r = from_mixed( val = c case = c ).",
    "r = from_mixed( val = c case = 'a' ).",
  ];
  for (const statement of valid) {
    it("ok, " + statement, () => {
      expect(issuesOf(statement)).to.deep.equal([]);
    });
  }

  const invalid = [
    "r = to_mixed( val = c case = x ).",
    "r = to_mixed( val = c case = i ).",
    "r = to_mixed( val = c case = s ).",
    "r = to_mixed( val = c case = cs ).",
    "r = to_mixed( val = c case = `a` ).",
    "r = to_mixed( val = c case = |a| ).",
    "r = to_mixed( val = c case = 1 ).",
    "r = to_mixed( val = c case = i && 'a' ).",
    "r = to_mixed( val = c case = to_upper( c ) ).",
    "r = from_mixed( val = c case = s ).",
    "r = from_mixed( val = c case = |a| ).",
  ];
  for (const statement of invalid) {
    it("error, " + statement, () => {
      expect(issuesOf(statement)).to.deep.equal(["Method parameter type not compatible, CASE"]);
    });
  }

});
