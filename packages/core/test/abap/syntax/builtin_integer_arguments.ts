import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
DATA s TYPE string.
DATA r TYPE i.
DATA c TYPE c LENGTH 10.
DATA f TYPE f.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA i8 TYPE int8.
DATA b TYPE int1.
DATA i2 TYPE int2.
DATA t TYPE t.
DATA ul TYPE utclong.
DATA dref TYPE REF TO i.
DATA oref TYPE REF TO object.
DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA: BEGIN OF chars, a TYPE c LENGTH 2, END OF chars.
DATA: BEGIN OF ints, a TYPE i, END OF ints.
`;

// arguments of type i of built-in functions are converted to i
const calls = [
  "s = substring( val = `abc` off = OP ).",
  "s = substring( val = `abc` len = OP ).",
  "s = substring_after( val = `abc` sub = `b` occ = OP ).",
  "s = substring_before( val = `abc` sub = `b` len = OP ).",
  "s = substring_from( val = `abc` sub = `b` len = OP ).",
  "s = substring_to( val = `abc` sub = `b` occ = OP ).",
  "r = find( val = `abc` sub = `b` off = OP ).",
  "r = find_end( val = `abc` sub = `b` occ = OP ).",
  "r = find_any_of( val = `abc` sub = `b` len = OP ).",
  "r = find_any_not_of( val = `abc` sub = `b` occ = OP ).",
  "r = count( val = `abc` sub = `b` off = OP ).",
  "r = count_any_of( val = `abc` sub = `b` len = OP ).",
  "r = count_any_not_of( val = `abc` sub = `b` off = OP ).",
  "s = segment( val = `a,b` index = OP sep = `,` ).",
  "s = shift_left( val = `abc` places = OP ).",
  "s = shift_right( val = `abc` circular = OP ).",
  "s = insert( val = `abc` sub = `x` off = OP ).",
  "s = replace( val = `abc` sub = `b` with = `x` occ = OP ).",
  "s = match( val = `abc` pcre = `b` occ = OP ).",
  "IF matches( val = `abc` pcre = `b` off = OP ). ENDIF.",
  "IF contains( val = `abc` sub = `b` occ = OP ). ENDIF.",
  "IF contains_any_of( val = `abc` sub = `b` len = OP ). ENDIF.",
  "r = char_off( val = `abc` add = OP ).",
  "s = to_mixed( val = `abc` min = OP ).",
  "s = from_mixed( val = `abc` min = OP ).",
  "ul = utclong_add( val = ul days = OP ).",
  "ul = utclong_add( val = ul minutes = OP ).",
];

describe("syntax.ts, arguments of type i of built-in functions are converted to i", () => {
  for (const call of [...calls, "xs = boolx( bool = s IS INITIAL bit = OP )."]) {
    for (const operand of ["r", "b", "i2", "c", "f", "x", "s", "xs", "i8", "t", "chars"]) {
      const code = call.replace("OP", operand);
      it(`${code} is valid`, () => {
        expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
      });
    }
  }

  for (const call of calls) {
    for (const operand of ["ul", "dref", "oref", "tab", "ints"]) {
      const code = call.replace("OP", operand);
      it(`${code} is not valid`, () => {
        expect(runProgram(declarations + code).length).to.equal(1);
      });
    }
  }
});
