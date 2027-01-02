import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `REPORT zfoobar.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
DATA e TYPE en.
DATA r TYPE string.
DATA k TYPE i.
`;

describe("syntax, enumerated type as an argument of a string function", () => {

  // converted to the name of the enumerated constant
  const fine = [
    "r = to_upper( e ).",
    "r = to_lower( e1 ).",
    "r = to_mixed( e1 ).",
    "r = from_mixed( e1 ).",
    "r = condense( e1 ).",
    "r = condense( val = 'aE1' del = e1 ).",
    "r = reverse( e1 ).",
    "r = shift_left( e1 ).",
    "r = shift_right( val = 'aE1' sub = e1 ).",
    "r = substring( val = e1 off = 1 ).",
    "r = substring_after( val = e1 sub = 'E' ).",
    "r = replace( val = e1 sub = 'E' with = 'F' ).",
    "r = insert( val = 'abc' sub = e1 off = 1 ).",
    "r = repeat( val = e1 occ = 2 ).",
    "r = segment( val = 'aE1b' index = 1 sep = e1 ).",
    "r = translate( val = e1 from = 'E' to = 'F' ).",
    "r = escape( val = e1 format = 1 ).",
    "r = match( val = e1 pcre = '[0-9]' ).",
    "r = cmax( val1 = e1 val2 = 'D' ).",
    "IF contains( val = e1 sub = 'E' ).\nENDIF.",
    "IF matches( val = e1 pcre = 'E.' ).\nENDIF.",
  ];
  for (const f of fine) {
    it("fine, " + f, () => {
      expect(runProgram(declarations + f).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  // a character-like operand is needed
  const errors = [
    "k = strlen( e1 ).",
    "k = numofchar( e1 ).",
    "k = find( val = e1 sub = 'E' ).",
    "k = find_any_of( val = e1 sub = 'E' ).",
    "k = count( val = 'aE1' sub = e1 ).",
    "k = distance( val1 = e1 val2 = 'E2' ).",
    "r = to_mixed( val = 'a_b' sep = '_' case = e1 ).",
  ];
  for (const e of errors) {
    it("error, " + e, () => {
      expect(runProgram(declarations + e).length).to.equal(1);
    });
  }
});
