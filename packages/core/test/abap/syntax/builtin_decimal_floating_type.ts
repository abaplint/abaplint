import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
DATA i TYPE i.
DATA i8 TYPE int8.
DATA p TYPE p LENGTH 3 DECIMALS 2.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA d34 TYPE decfloat34.
DATA c TYPE c LENGTH 5.
DATA d TYPE d.
FIELD-SYMBOLS <any> TYPE any.
`;

function typeOf(code: string, name: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name)?.getType().toABAP();
}

describe("syntax.ts, decimal floating point result of a built-in function", () => {
  const types: {code: string, type: string}[] = [
    {code: `sqrt( d16 )`, type: "decfloat16"},
    {code: `sqrt( d34 )`, type: "decfloat34"},
    {code: `exp( d16 )`, type: "decfloat16"},
    {code: `log( d16 )`, type: "decfloat16"},
    {code: `log10( d34 )`, type: "decfloat34"},
    {code: `sqrt( <any> )`, type: "decfloat34"},
    {code: `sqrt( d16 + i )`, type: "decfloat16"},
    {code: `sqrt( d16 + d34 )`, type: "decfloat34"},
    {code: `sqrt( d16 ) + i`, type: "decfloat16"},
    {code: `sqrt( i ) + d16`, type: "decfloat16"},
    {code: `sqrt( i ) + d34`, type: "decfloat34"},
    {code: `sqrt( i )`, type: "f"},
    {code: `sqrt( i8 )`, type: "f"},
    {code: `sqrt( p )`, type: "f"},
    {code: `sqrt( f )`, type: "f"},
    {code: `sqrt( c )`, type: "f"},
    {code: `sqrt( d )`, type: "f"},
    {code: `exp( p )`, type: "f"},
    {code: `i + sqrt( i )`, type: "f"},
    {code: `sin( f )`, type: "f"},
    {code: `factorial( i )`, type: "f"},
    {code: `factorial( d34 )`, type: "decfloat34"},
    {code: `binomial( n = i k = 2 )`, type: "f"},
    {code: `binomial( n = d34 k = 2 )`, type: "decfloat34"},
    {code: `erf( i )`, type: "f"},
    {code: `erf( d34 )`, type: "decfloat34"},
    {code: `erfc( f )`, type: "f"},
    {code: `erf_inv( f )`, type: "f"},
    {code: `erfc_inv( d34 )`, type: "decfloat34"},
    {code: `gamma( i )`, type: "f"},
    {code: `gamma( d34 ) + i`, type: "decfloat34"},
    {code: `log_gamma( f )`, type: "f"},
    {code: `gamma_lower( arg = i limit = f )`, type: "f"},
    {code: `gamma_lower( arg = d34 limit = d34 )`, type: "decfloat34"},
    {code: `gamma_lower( arg = f limit = f normalized = 'X' )`, type: "f"},
    {code: `gamma_lower( arg = f limit = f inverse = 'X' normalized = 'X' )`, type: "f"},
  ];

  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      const code = `DATA(y) = ${t.code}.`;
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
      expect(typeOf(code, "y")).to.equal(t.type);
    });
  }

  const valid = [
    `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS flt IMPORTING v TYPE f.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD flt.
  ENDMETHOD.
ENDCLASS.
FORM foo.
  lcl=>flt( sqrt( d34 ) ).
  lcl=>flt( v = exp( d16 ) ).
ENDFORM.`,
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
