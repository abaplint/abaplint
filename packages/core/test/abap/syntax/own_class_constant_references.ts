import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

/** the references in the row of the statement, as "type position -> row the resolved identifier is defined in" */
function run(code: string, statement: string, filename = "zfoobar.prog.abap"): string[] {
  const reg = new Registry().addFile(new MemoryFile(filename, code)).parse();
  const result = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run();
  expect(result.issues.map(i => i.getMessage())).to.deep.equal([]);

  const row = code.split("\n").findIndex(line => line.includes(statement)) + 1;
  expect(row).to.be.greaterThan(0);
  const found: string[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    for (const r of node.getData().references) {
      if (r.position.getStart().getRow() === row) {
        found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()} ${r.resolved?.getStart().getRow()}`);
      }
    }
    node.getChildren().forEach(collect);
  };
  collect(result.spaghetti.getTop());
  return found;
}

const inClass = (statement: string) => `REPORT zfoobar.
CLASS sup DEFINITION.
  PUBLIC SECTION.
    CONSTANTS inherited TYPE i VALUE 3.
ENDCLASS.
CLASS sup IMPLEMENTATION.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    CONSTANTS one TYPE i VALUE 3.
    CONSTANTS: BEGIN OF struc, a TYPE i VALUE 1, END OF struc.
    ${statement}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;

const inInterface = (statement: string) => `INTERFACE zif_foobar PUBLIC.
  CONSTANTS one TYPE i VALUE 3.
  ${statement}
ENDINTERFACE.`;

describe("syntax, references of a constant named with the class being defined", () => {

  for (const statement of [
    "DATA foo TYPE i VALUE lcl=>one.",
    "CLASS-DATA foo TYPE i VALUE lcl=>one.",
    "CONSTANTS foo TYPE i VALUE lcl=>one.",
    "DATA foo TYPE c LENGTH lcl=>one.",
    "TYPES foo TYPE c LENGTH lcl=>one.",
  ]) {
    it(statement, () => {
      expect(run(inClass(statement), statement)).to.deep.equal(["Object lcl -> lcl 8", "Read From one -> one 10"]);
    });
  }

  it("structured constant", () => {
    const statement = "DATA foo TYPE i VALUE lcl=>struc-a.";
    expect(run(inClass(statement), statement)).to.deep.equal(["Object lcl -> lcl 8", "Read From struc -> struc 11"]);
  });

  it("inherited constant", () => {
    const statement = "DATA foo TYPE i VALUE lcl=>inherited.";
    expect(run(inClass(statement), statement)).to.deep.equal(["Object lcl -> lcl 8", "Read From inherited -> inherited 4"]);
  });

  it("without the class name", () => {
    const statement = "DATA foo TYPE i VALUE one.";
    expect(run(inClass(statement), statement)).to.deep.equal(["Read From one -> one 10"]);
  });

  it("DEFAULT of a parameter", () => {
    const statement = "EVENTS foo EXPORTING VALUE(bar) TYPE i DEFAULT lcl=>one.";
    expect(run(inClass(statement), statement)).to.deep.equal(["Object lcl -> lcl 8", "Read From one -> one 10"]);
  });

  for (const statement of [
    "CONSTANTS foo TYPE i VALUE zif_foobar=>one.",
    "DATA foo TYPE c LENGTH zif_foobar=>one.",
    "METHODS foo IMPORTING bar TYPE i DEFAULT zif_foobar=>one.",
  ]) {
    it("global interface, " + statement, () => {
      expect(run(inInterface(statement), statement, "zif_foobar.intf.abap")).to.deep.equal([
        "Object zif_foobar -> zif_foobar 1", "Read From one -> one 2"]);
    });
  }

  it("another class", () => {
    const statement = "DATA bar TYPE i VALUE lcl=>one.";
    const code = inClass("") + `\nCLASS lc2 DEFINITION.\n  PUBLIC SECTION.\n    ${statement}\nENDCLASS.\nCLASS lc2 IMPLEMENTATION.\nENDCLASS.`;
    expect(run(code, statement)).to.deep.equal(["Object lcl -> lcl 8", "Read From one -> one 10"]);
  });

});
