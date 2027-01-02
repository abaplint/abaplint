import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA d34 TYPE decfloat34.
DATA c TYPE c LENGTH 5.
DATA r TYPE string.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <numeric> TYPE numeric.
FIELD-SYMBOLS <decfloat> TYPE decfloat.
`;

describe("syntax.ts, decimal floating point argument of a trigonometric or hyperbolic function", () => {
  const functions = ["sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh"];

  for (const name of functions) {
    for (const argument of ["d16", "d34", "<decfloat>"]) {
      it(`${name}( ${argument} ) is an error`, () => {
        const issues = runProgram(declarations + `r = |{ ${name}( ${argument} ) }|.`);
        expect(issues.map(issue => issue.getMessage())).to.deep.equal(
          [`${name}( ) cannot be used with a decimal floating point argument`]);
      });
    }

    it(`${name}( f ) is valid`, () => {
      const issues = runProgram(declarations + `r = |{ ${name}( f ) }|.`);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }

  const invalid = [
    `sin( d16 + 1 )`,
    `sin( i + d34 )`,
    `sin( - d16 )`,
    `sin( abs( d16 ) )`,
    `sin( sqrt( d34 ) )`,
    `sin( nmax( val1 = i val2 = d16 ) )`,
    `sin( CONV decfloat34( i ) )`,
  ];

  for (const code of invalid) {
    it(`f = ${code} is an error`, () => {
      const issues = runProgram(declarations + `f = ${code}.`);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal(
        ["sin( ) cannot be used with a decimal floating point argument"]);
    });
  }

  const valid = [
    `sin( i )`,
    `sin( i + 1 )`,
    `sin( p )`,
    `sin( c )`,
    `sin( strlen( r ) )`,
    `sin( sqrt( f ) )`,
    `sin( CONV f( d16 ) )`,
    `sin( <any> )`,
    `sin( <numeric> )`,
    `sin( 1 + <any> )`,
    `sin( <numeric> * 2 )`,
    `sin( abs( <any> ) )`,
    `sin( sqrt( <any> ) )`,
  ];

  for (const code of valid) {
    it(`f = ${code} is valid`, () => {
      const issues = runProgram(declarations + `f = ${code}.`);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
