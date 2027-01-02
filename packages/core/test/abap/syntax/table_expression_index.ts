import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {IntegerType} from "../../../src/abap/types/basic";

const declarations = `
TYPES: BEGIN OF ty_row,
         n TYPE i,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA s TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE SORTED KEY k COMPONENTS n.
DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA row TYPE ty_row.
DATA str TYPE string.
DATA x TYPE i.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

function inferredTypes(code: string) {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope!.getData().references
    .filter(r => r.referenceType === ReferenceType.InferredType)
    .map(r => r.resolved instanceof TypedIdentifier ? r.resolved.getType() : undefined);
}

describe("syntax.ts, # in the index of a table expression", () => {
  const valid = [
    `x = t[ CONV #( '2' ) ]-n.`,
    `x = t[ CONV #( str ) ]-n.`,
    `x = t[ COND #( WHEN x = 0 THEN 2 ) ]-n.`,
    `x = t[ SWITCH #( x WHEN 0 THEN 2 ) ]-n.`,
    `x = t[ EXACT #( '2' ) ]-n.`,
    `x = t[ VALUE #( ) ]-n.`,
    `x = t[ REDUCE #( INIT r = 0 FOR w IN t NEXT r = r + w-n ) ]-n.`,
    `x = s[ KEY k INDEX CONV #( '2' ) ]-n.`,
    `x = s[ KEY k INDEX COND #( WHEN x = 0 THEN 2 ) ]-n.`,
    `str = strings[ CONV #( '2' ) ].`,
    `t[ CONV #( '2' ) ]-n = 2.`,
  ];
  for (const code of valid) {
    it(`ok, the inferred type is i, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
      const types = inferredTypes(code);
      expect(types.length).to.equal(1);
      expect(types[0]).to.be.instanceof(IntegerType);
    });
  }

  const invalid = [
    `x = t[ CONV #( row ) ]-n.`,
    `x = s[ KEY k INDEX CONV #( row ) ]-n.`,
  ];
  for (const code of invalid) {
    it(`error, not an index, ${code}`, () => {
      expect(messages(code).length).to.equal(1);
    });
  }

  it("ok, # in a key component still takes the type of the component", () => {
    expect(messages(`x = t[ n = CONV #( '2' ) ]-n.`)).to.deep.equal([]);
  });
});
