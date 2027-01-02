import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
TYPES: BEGIN OF ty_struc,
         field TYPE i,
       END OF ty_struc.
DATA i TYPE i.
DATA f TYPE f.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA c TYPE c LENGTH 10.
DATA d TYPE d.
DATA s TYPE string.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA u TYPE utclong.
DATA ref TYPE REF TO i.
DATA struc TYPE ty_struc.
DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
`;

const constructors = [
  `CONV i( 1 )`,
  `COND i( WHEN i = 0 THEN 1 )`,
  `SWITCH i( i WHEN 0 THEN 1 )`,
  `VALUE i( )`,
  `EXACT i( 1 )`,
  `REDUCE i( INIT a = 0 FOR j = 1 UNTIL j > 2 NEXT a = a + j )`,
];

function typeOf(code: string, name: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name)?.getType().toABAP();
}

describe("syntax.ts, calculation starting with a constructor expression", () => {
  for (const constructor of constructors) {
    it(`error, unknown operand after ${constructor}`, () => {
      const issues = runProgram(declarations + `i = ${constructor} + nonexisting.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain(`"nonexisting" not found`);
    });

    it(`error, reference after ${constructor}`, () => {
      const issues = runProgram(declarations + `i = ${constructor} + ref.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal(`"ref" is a reference, it cannot be used in a calculation`);
    });

    it(`ok, operands after ${constructor}`, () => {
      const issues = runProgram(declarations + `i = ${constructor} + i * 2 - strlen( s ) + tab[ 1 ] + ref->*.`);
      expect(issues.length).to.equal(0);
    });

    it(`packed operand after ${constructor}`, () => {
      expect(typeOf(`DATA(y) = ${constructor} + p.`, "y")).to.equal("p LENGTH 8 DECIMALS 0");
    });
  }

  it("error, reference after CORRESPONDING", () => {
    const issues = runProgram(declarations + `i = CORRESPONDING ty_struc( struc ) + ref.`);
    expect(issues[0]?.getMessage()).to.equal(`"ref" is a reference, it cannot be used in a calculation`);
  });

  it("error, utclong after a constructor expression", () => {
    const issues = runProgram(declarations + `i = CONV i( 1 ) + u.`);
    expect(issues[0]?.getMessage()).to.equal(`"u" is a time stamp of type utclong, it cannot be used in a calculation`);
  });

  it("error, bit operator after a numeric constructor expression", () => {
    const issues = runProgram(declarations + `xs = CONV i( 1 ) BIT-OR xs.`);
    expect(issues[0]?.getMessage()).to.equal("Operator only valid for XSTRING or HEX");
  });

  it("ok, bit operator after a byte-like constructor expression", () => {
    const issues = runProgram(declarations + `xs = CONV xstring( x ) BIT-OR xs.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, concatenation after constructor expressions", () => {
    const issues = runProgram(declarations + `
s = CONV string( c ) && c.
s = COND #( WHEN i = 0 THEN 'A' ) && 'B' && s.`);
    expect(issues.length).to.equal(0);
  });

  it("error, nothing to derive the type of VALUE # from", () => {
    const issues = runProgram(declarations + `DATA(y) = VALUE #( ) + 1.`);
    expect(issues[0]?.getMessage()).to.equal("No source type determined");
  });

  const types: {code: string, type: string}[] = [
    {code: `CONV i( 1 )`, type: "i"},
    {code: `CONV i( 1 ) + 1`, type: "i"},
    {code: `CONV i( 1 ) + f`, type: "f"},
    {code: `CONV i( 1 ) ** 2`, type: "f"},
    {code: `COND #( WHEN i = 0 THEN i ) + p`, type: "p LENGTH 8 DECIMALS 0"},
    {code: `CONV d( d ) - d`, type: "i"},
    {code: `EXACT i( 1 )`, type: "i"},
    {code: `EXACT #( c ) + 1`, type: "p LENGTH 8 DECIMALS 0"},
    {code: `EXACT i( i + 1 ) + f`, type: "f"},
    {code: `EXACT string( c ) && 'a'`, type: "string"},
    {code: `CONV i( 1 ) && 'a'`, type: "string"},
    {code: `VALUE i( ) && s`, type: "string"},
  ];

  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      expect(typeOf(`DATA(y) = ${t.code}.`, "y")).to.equal(t.type);
    });
  }
});
