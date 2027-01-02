import {expect} from "chai";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {IReference, ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Release} from "../../../src/version";
import {getABAPObjects} from "../../get_abap";
import {runProgram} from "./_syntax_utils";

const definitions = `
INTERFACE lif.
ENDINTERFACE.
CLASS lcl_1 DEFINITION.
  PUBLIC SECTION.
    DATA next TYPE REF TO lcl_1.
ENDCLASS.
CLASS lcl_1 IMPLEMENTATION.
ENDCLASS.
CLASS lcl_2 DEFINITION INHERITING FROM lcl_1.
ENDCLASS.
CLASS lcl_2 IMPLEMENTATION.
ENDCLASS.
TYPES: BEGIN OF ty_row,
         n TYPE i,
         o TYPE REF TO lcl_1,
         i TYPE REF TO lif,
         x TYPE REF TO object,
         BEGIN OF s,
           o TYPE REF TO lcl_1,
         END OF s,
       END OF ty_row.
TYPES ty_t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY kn COMPONENTS n.

START-OF-SELECTION.
  DATA t TYPE ty_t.
  DATA w TYPE ty_row.
  DATA o1 TYPE REF TO lcl_1.
  DATA tab TYPE STANDARD TABLE OF REF TO lcl_1 WITH EMPTY KEY.
  DATA rows TYPE STANDARD TABLE OF REF TO ty_row WITH EMPTY KEY.
  DATA row TYPE REF TO ty_row.
`;

function program(abap: string): string {
  return definitions + abap + (abap.startsWith("LOOP") ? "\nENDLOOP." : "");
}

function run(abap: string): string[] {
  return runProgram(program(abap), [], Release.v816, ".").map(i => i.getMessage());
}

function references(abap: string): IReference[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", program(abap))).parse();
  const refs: IReference[] = [];
  const visit = (node: ReturnType<ReturnType<SyntaxLogic["run"]>["spaghetti"]["getTop"]>): void => {
    refs.push(...node.getData().references);
    for (const child of node.getChildren()) {
      visit(child);
    }
  };
  visit(new SyntaxLogic(reg, getABAPObjects(reg)[0]).run().spaghetti.getTop());
  return refs;
}

describe("syntax, IS INSTANCE OF in WHERE of an internal table", () => {

  const ok = [
    "LOOP AT tab INTO o1 WHERE table_line IS INSTANCE OF lcl_2.",
    "LOOP AT tab INTO o1 WHERE table_line IS NOT INSTANCE OF lcl_2.",
    "LOOP AT tab INTO o1 WHERE NOT table_line IS INSTANCE OF lcl_2.",
    "LOOP AT tab INTO o1 WHERE ( table_line IS INSTANCE OF lcl_2 ) OR table_line IS INITIAL.",
    "LOOP AT t INTO w WHERE o IS INSTANCE OF lcl_2 AND n = 1.",
    "LOOP AT t INTO w WHERE s-o IS INSTANCE OF lcl_2.",
    "LOOP AT t INTO w WHERE o->next IS INSTANCE OF lcl_2.",
    "LOOP AT t INTO w WHERE i IS INSTANCE OF lcl_2.",
    "LOOP AT t INTO w WHERE o IS INSTANCE OF lif.",
    "LOOP AT t INTO w WHERE x IS INSTANCE OF lcl_2.",
    "LOOP AT t INTO w WHERE o IS INSTANCE OF object.",
    "LOOP AT t INTO w USING KEY kn WHERE n = 1 AND o IS INSTANCE OF lcl_2.",
    "LOOP AT rows INTO row WHERE table_line->o IS INSTANCE OF lcl_2.",
    "READ TABLE t INTO w WHERE o IS INSTANCE OF lcl_2.",
    "DELETE tab WHERE table_line IS INSTANCE OF lcl_2.",
    "MODIFY t FROM w TRANSPORTING n WHERE o IS INSTANCE OF lcl_2.",
    "DATA(u) = VALUE ty_t( FOR r IN t WHERE ( o IS INSTANCE OF lcl_2 ) ( r ) ).",
    "DATA(u) = REDUCE i( INIT y = 0 FOR r IN tab WHERE ( table_line IS INSTANCE OF lcl_2 ) NEXT y = y + 1 ).",
  ];
  for (const abap of ok) {
    it(abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const errors: [string, string][] = [
    ["LOOP AT t INTO w WHERE o IS INSTANCE OF nope.", "Class NOPE not found"],
    ["LOOP AT t INTO w WHERE o IS INSTANCE OF o1.", "Class O1 not found"],
    ["DELETE t WHERE o IS INSTANCE OF nope.", "Class NOPE not found"],
    ["LOOP AT t INTO w WHERE zz IS INSTANCE OF lcl_2.", "zz"],
    ["LOOP AT t INTO w USING KEY kn WHERE o IS INSTANCE OF lcl_2.", "cannot be optimized"],
  ];
  for (const [abap, message] of errors) {
    it(abap + " => " + message, () => {
      const issues = run(abap);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.include(message);
    });
  }

  it("the class is referenced", () => {
    const refs = references("LOOP AT tab INTO o1 WHERE table_line IS INSTANCE OF lcl_2.")
      .filter(r => r.referenceType === ReferenceType.ObjectOrientedReference
        && r.position.getName().toUpperCase() === "LCL_2");
    expect(refs.length).to.equal(1);
    expect(refs[0].resolved?.getName().toUpperCase()).to.equal("LCL_2");
  });

  it("an unknown global class is a void reference", () => {
    const refs = references("LOOP AT t INTO w WHERE x IS INSTANCE OF cl_unknown.")
      .filter(r => r.referenceType === ReferenceType.ObjectOrientedVoidReference);
    expect(refs.map(r => r.extra?.ooName)).to.deep.equal(["CL_UNKNOWN"]);
  });
});
