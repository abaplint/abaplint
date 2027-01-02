import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";

const types = `
TYPES ty_strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES: BEGIN OF ty_in,
         a      TYPE i,
         values TYPE ty_strings,
       END OF ty_in.
TYPES ty_ins TYPE STANDARD TABLE OF ty_in WITH EMPTY KEY.
TYPES: BEGIN OF ty_box,
         first TYPE ty_in,
         rows  TYPE ty_ins,
       END OF ty_box.
DATA rb TYPE REF TO ty_box.
DATA rd TYPE REF TO data.
`;

/** the types inferred for the # of the given row, left to right */
function inferred(code: string, row: number): string[] {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, types + code)).parse();
  const result = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run();
  const found: {col: number, type: string}[] = [];
  const visit = (node: ISpaghettiScopeNode): void => {
    for (const r of node.getData().references) {
      if (r.referenceType === ReferenceType.InferredType
          && r.position.getName() === "#"
          && r.position.getStart().getRow() === types.split("\n").length + row - 1
          && r.resolved instanceof TypedIdentifier) {
        const type = r.resolved.getType();
        found.push({col: r.position.getStart().getCol(), type: type.getQualifiedName() ?? type.toABAP()});
      }
    }
    node.getChildren().forEach(visit);
  };
  visit(result.spaghetti.getTop());
  return found.sort((a, b) => a.col - b.col).map(f => f.type);
}

describe("syntax.ts, the content of NEW of a data type infers from what it fills", () => {

  const valid = [
    "rb = NEW ty_box( first = VALUE #( a = 1 ) ).",
    "rb = NEW ty_box( first = VALUE #( values = VALUE #( ( `+` ) ( `-` ) ) ) ).",
    "rb = NEW ty_box( rows = VALUE #( ( a = 1 ) ( a = 2 ) ) ).",
    "rd = NEW ty_box( first = VALUE #( values = VALUE #( ( `x` ) ) ) ).",
    "rb = NEW #( first = VALUE #( a = 3 ) ).",
    "DATA(ri) = NEW ty_ins( ( a = 1 values = VALUE #( ( `y` ) ) ) ).",
    "DATA(rv) = NEW ty_ins( ( VALUE #( a = 4 ) ) ).",
    "DATA(rs) = NEW ty_in( VALUE #( a = 5 ) ).",
  ];
  for (const code of valid) {
    it(code, () => {
      expect(runProgram(types + code).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  it("a structured component, the # is the component type", () => {
    const code = "rb = NEW ty_box( first = VALUE #( a = 1 ) ).";
    expect(inferred(code, 1)).to.deep.equal(["ty_in"]);
  });

  it("a table in a structured component, each # is the type it fills", () => {
    const code = "rb = NEW ty_box( first = VALUE #( values = VALUE #( ( `+` ) ) ) ).";
    expect(inferred(code, 1)).to.deep.equal(["ty_in", "ty_strings"]);
  });

  it("a row, the # is the row type", () => {
    const code = "DATA(rv) = NEW ty_ins( ( VALUE #( a = 4 ) ) ).";
    expect(inferred(code, 1)).to.deep.equal(["ty_in"]);
  });

  it("a single value, the # is the type of the new data object", () => {
    const code = "DATA(rs) = NEW ty_in( VALUE #( a = 5 ) ).";
    expect(inferred(code, 1)).to.deep.equal(["ty_in"]);
  });

  it("error, a component the inner type does not have", () => {
    const code = "rb = NEW ty_box( first = VALUE #( zz = 1 ) ).";
    expect(runProgram(types + code).length).to.equal(1);
  });

});
