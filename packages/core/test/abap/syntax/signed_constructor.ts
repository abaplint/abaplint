import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";

const declarations = `
TYPES: BEGIN OF ty_struc,
         field TYPE i,
       END OF ty_struc.
DATA i TYPE i.
DATA f TYPE f.
DATA c TYPE c LENGTH 10.
DATA d TYPE d.
DATA s TYPE string.
DATA x TYPE x LENGTH 4.
DATA ref TYPE REF TO i.
DATA struc TYPE ty_struc.
DATA tab TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

function scopeOf(code: string) {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  return new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
}

describe("syntax.ts, constructor expression behind a leading sign", () => {
  const unknownField = [
    `i = - CONV i( nonexisting ).`,
    `i = + CONV i( nonexisting ).`,
    `i = - - CONV i( nonexisting ).`,
    `i = - ( - CONV i( nonexisting ) ).`,
    `i = 1 - - CONV i( nonexisting ).`,
    `i = - CONV i( 1 ) + nonexisting.`,
    `i = - COND i( WHEN i = 0 THEN nonexisting ).`,
    `i = - COND #( WHEN i = 0 THEN nonexisting ).`,
    `i = - SWITCH i( i WHEN 1 THEN nonexisting ).`,
    `i = - REDUCE i( INIT a = 0 FOR j = 1 UNTIL j > 3 NEXT a = a + nonexisting ).`,
    `i = - EXACT i( nonexisting ).`,
    `i = abs( - CONV i( nonexisting ) ).`,
    `IF i = - CONV i( nonexisting ).
ENDIF.`,
  ];
  for (const code of unknownField) {
    it(`error, unknown field, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(`"nonexisting" not found`);
    });
  }

  for (const code of [
    `i = - COND nonexisting( WHEN i = 0 THEN 7 ).`,
    `i = - CONV nonexisting( c ).`,
  ]) {
    it(`unknown type, ${code}`, () => {
      // the error namespace is everything, so the type is expected to be found
      const reg = new Registry(new Config(JSON.stringify({
        global: {files: "/**/*.*"},
        syntax: {errorNamespace: ".", version: "v758"},
        rules: {unknown_types: true},
      })));
      reg.addFile(new MemoryFile("zfoobar.prog.abap", declarations + code)).parse();
      const found = reg.findIssues().map(i => i.getMessage());
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain("NONEXISTING not found");
    });
  }

  for (const code of [
    `i = - CONV #( c ).`,
    `i = - VALUE #( ).`,
    `struc = - VALUE #( field = 1 ).`,
    `struc = - CORRESPONDING #( struc ).`,
  ]) {
    it(`error, the type is not derived from the target, ${code}`, () => {
      expect(messages(code)).to.deep.equal(["No source type determined"]);
    });
  }

  const notNumeric: {code: string, message: string}[] = [
    {code: `i = - REF #( i ).`, message: `"REF #( )" is a reference, it cannot be used in a calculation`},
    {code: `i = - COND #( WHEN i = 1 THEN ref ).`, message: `"COND #( )" is a reference, it cannot be used in a calculation`},
    {code: `i = - CONV utclong( c ).`,
      message: `"CONV utclong( )" is a time stamp of type utclong, it cannot be used in a calculation`},
    {code: `i = - CONV utclong( c ) + 1.`,
      message: `"CONV utclong( )" is a time stamp of type utclong, it cannot be used in a calculation`},
  ];
  for (const t of notNumeric) {
    it(`error, not numeric, ${t.code}`, () => {
      expect(messages(t.code)).to.deep.equal([t.message]);
    });
  }

  for (const code of [
    `i = - VALUE ty_struc( field = 2 ).`,
    `i = - CORRESPONDING ty_struc( struc ).`,
    `i = - FILTER #( tab WHERE table_line = 1 ).`,
  ]) {
    it(`error, structure or table, ${code}`, () => {
      expect(messages(code).length).to.equal(1);
    });
  }

  const valid = [
    `i = - CONV i( c ).`,
    `i = - CONV string( i ).`,
    `i = - CONV d( i ).`,
    `i = - CONV xstring( c ).`,
    `s = - CONV i( c ).`,
    `d = - CONV i( c ).`,
    `i = - VALUE i( ).`,
    `i = + EXACT i( c ).`,
    `i = - EXACT #( c ).`,
    `i = - COND #( WHEN i = 1 THEN 2 ).`,
    `i = - COND #( WHEN i = 1 THEN 2 ) + 1.`,
    `i = - SWITCH #( i WHEN 1 THEN 2 ).`,
    `i = - REDUCE i( INIT a = 0 FOR j = 1 UNTIL j > 3 NEXT a = a + 1 ).`,
    `i = - CONV i( c ) + CONV i( c ) * i.`,
  ];
  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }

  const packed = "p LENGTH 8 DECIMALS 0";
  const types: {code: string, type: string}[] = [
    {code: `- CONV i( c )`, type: "i"},
    {code: `- CONV f( i )`, type: "f"},
    {code: `- CONV string( i )`, type: packed},
    {code: `- CONV d( i )`, type: "i"},
    {code: `- CONV i( c ) + f`, type: "f"},
    {code: `- EXACT #( c )`, type: packed},
    {code: `- COND #( WHEN i = 1 THEN 2 )`, type: "i"},
    {code: `- COND #( WHEN i = 1 THEN c )`, type: packed},
    {code: `- SWITCH #( i WHEN 1 THEN c )`, type: packed},
    {code: `- REDUCE #( INIT a = 0 FOR j = 1 UNTIL j > 3 NEXT a = a + 1 )`, type: "i"},
  ];
  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      const code = `DATA(y) = ${t.code}.`;
      expect(messages(code)).to.deep.equal([]);
      expect(scopeOf(code)?.findVariable("y")?.getType().toABAP()).to.equal(t.type);
    });
  }

  it("the inferred type is recorded, it does not come from the target", () => {
    const references = scopeOf(`f = - COND #( WHEN i = 1 THEN 2 ).`)?.getData().references || [];
    const inferred = references.filter(r => r.referenceType === ReferenceType.InferredType);
    expect(inferred.length).to.equal(1);
    expect((inferred[0].resolved as TypedIdentifier).getType().toABAP()).to.equal("i");
  });
});
