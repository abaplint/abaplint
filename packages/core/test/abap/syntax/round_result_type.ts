import {expect} from "chai";
import {runProgram} from "./syntax";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
DATA i TYPE i.
DATA p TYPE p LENGTH 3 DECIMALS 2.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA c TYPE c LENGTH 5.
DATA d TYPE d.
`;

function typeOf(code: string, name: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name)?.getType().toABAP();
}

describe("syntax.ts, result type of round( ) and rescale( )", () => {
  const types: {code: string, type: string}[] = [
    {code: `round( val = i dec = 0 )`, type: "decfloat34"},
    {code: `round( val = p dec = 1 )`, type: "decfloat34"},
    {code: `round( val = f dec = 1 )`, type: "decfloat34"},
    {code: `round( val = d16 prec = 1 )`, type: "decfloat34"},
    {code: `rescale( val = i dec = 1 )`, type: "decfloat34"},
    {code: `rescale( val = d16 prec = 3 )`, type: "decfloat34"},
    {code: `round( val = p dec = 0 ) + i`, type: "decfloat34"},
    {code: `rescale( val = d16 dec = 0 ) + d16`, type: "decfloat34"},
  ];

  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      const code = `DATA(y) = ${t.code}.`;
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
      expect(typeOf(code, "y")).to.equal(t.type);
    });
  }

  const valid = [
    `i = round( val = p dec = 0 ).`,
    `p = round( val = p dec = 1 ).`,
    `f = rescale( val = f dec = 1 ).`,
    `c = round( val = i dec = 0 ).`,
    `d = round( val = d dec = 0 ).`,
    `IF round( val = p dec = 0 ) = i. ENDIF.`,
    `DO round( val = p dec = 0 ) TIMES. ENDDO.`,
    `DATA(str) = |{ round( val = p dec = 1 ) DECIMALS = 1 }|.`,
    `DATA(str) = repeat( val = \`a\` occ = round( val = p dec = 0 ) ).`,
    `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
READ TABLE tab INDEX round( val = p dec = 0 ) INTO i.
i = tab[ round( val = p dec = 0 ) ].`,
    `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS int IMPORTING v TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD int.
  ENDMETHOD.
ENDCLASS.
FORM foo.
  lcl=>int( round( val = p dec = 0 ) ).
  lcl=>int( v = rescale( val = i dec = 0 ) ).
ENDFORM.`,
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
