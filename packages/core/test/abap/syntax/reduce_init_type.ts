import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ty_row,
         a TYPE c LENGTH 2,
         n TYPE i,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA x TYPE i.
DATA str TYPE string.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, REDUCE, INIT with TYPE", () => {
  const valid = [
    `x = REDUCE i( INIT s = 0 <z> TYPE ty_row FOR i = 1 UNTIL i > 3 NEXT <z> = t[ i ] s = s + <z>-n ).`,
    `x = REDUCE i( INIT s = 0 z TYPE ty_row FOR i = 1 UNTIL i > 3 NEXT z = t[ i ] s = s + z-n ).`,
    `x = REDUCE #( INIT s = 0 <z> TYPE ty_row FOR i = 1 UNTIL i > 3 NEXT <z> = t[ i ] s = s + <z>-n ).`,
    `x = REDUCE i( INIT s = 0 <z> = t[ 1 ] FOR i = 1 UNTIL i > 3 NEXT <z> = t[ i ] s = s + <z>-n ).`,
    `x = REDUCE i( INIT s TYPE i FOR i = 1 UNTIL i > 3 NEXT s = s + i ).`,
    `str = REDUCE string( INIT s TYPE i FOR i = 1 UNTIL i > 3 NEXT s = s + i ).`,
    `DATA(y) = REDUCE #( INIT s TYPE i FOR i = 1 UNTIL i > 3 NEXT s = s + i ).`,
    `x = REDUCE i( INIT s = 0 z TYPE string FOR i = 1 UNTIL i > 3 NEXT z = z && 'a' s = strlen( z ) ).`,
    `x = REDUCE i( INIT s = 0 z TYPE string FOR r IN t NEXT z = z && r-a s = strlen( z ) ).`,
  ];
  for (const code of valid) {
    it("ok, " + code, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  it("error, component not in the declared type", () => {
    const code = `x = REDUCE i( INIT s = 0 <z> TYPE ty_row FOR i = 1 UNTIL i > 3 NEXT <z> = t[ i ] s = s + <z>-foo ).`;
    expect(messages(code).length).to.equal(1);
    expect(messages(code)[0]).to.contain("foo");
  });
});

describe("syntax.ts, REDUCE, every INIT variable assigned behind NEXT", () => {
  const valid = [
    `x = REDUCE i( INIT s = 0 z = 0 FOR j = 0 WHILE j < 3 NEXT s = s + 1 z = z ).`,
    `x = REDUCE i( INIT s TYPE i <z> TYPE ty_row FOR j = 0 WHILE j < 3 NEXT s = s + 1 <z> = t[ 1 ] ).`,
    `x = REDUCE i( INIT s = 0 z = 0 FOR j = 0 WHILE j < 3 NEXT z = z S = s + 1 ).`,
  ];
  for (const code of valid) {
    it("ok, " + code, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  const invalid = [
    {code: `x = REDUCE i( INIT s = 0 z = 0 FOR j = 0 WHILE j < 3 NEXT s = s + 1 ).`, name: "z"},
    {code: `x = REDUCE i( INIT s TYPE i <z> TYPE ty_row FOR j = 0 WHILE j < 3 NEXT s = s + 1 ).`, name: "<z>"},
    {code: `x = REDUCE i( INIT s = 0 z = 0 FOR j = 0 WHILE j < 3 NEXT z = 1 ).`, name: "s"},
  ];
  for (const test of invalid) {
    it("error, " + test.code, () => {
      const found = messages(test.code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(test.name);
    });
  }
});
