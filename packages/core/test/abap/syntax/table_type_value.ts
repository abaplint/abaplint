import {expect} from "chai";
import {runProgram} from "./syntax";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

const parses = (code: string): boolean => {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
  const [file] = (reg.getFirstObject() as ABAPObject).getABAPFiles();
  return file.getStatements().some(s => s.get() instanceof Unknown) === false;
};

const run = (code: string) => {
  const program = `
DATA v TYPE i.
DATA value TYPE i.
DATA: BEGIN OF s, value TYPE i, END OF s.
CONSTANTS k5 TYPE i VALUE 5.
${code}`;
  // a parser error is not an issue of the syntax check
  return parses(program) ? runProgram(program).map(i => i.getMessage()) : ["parser error"];
};

const inClass = (code: string) => `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    ${code}
ENDCLASS.`;

describe("syntax.ts, VALUE IS INITIAL of a table type defined in the statement", () => {

  const tables = [
    "LIKE TABLE OF v",
    "LIKE STANDARD TABLE OF v",
    "LIKE TABLE OF value",
    "LIKE TABLE OF s-value",
    "LIKE TABLE OF REF TO v",
    "LIKE TABLE OF v INITIAL SIZE 5",
    "LIKE TABLE OF v INITIAL SIZE k5",
    "LIKE TABLE OF v WITH DEFAULT KEY",
    "LIKE TABLE OF v WITH EMPTY KEY INITIAL SIZE 5",
    "LIKE SORTED TABLE OF v WITH UNIQUE KEY table_line",
    "LIKE HASHED TABLE OF s WITH UNIQUE KEY value",
    "LIKE RANGE OF v",
    "TYPE TABLE OF i",
    "TYPE STANDARD TABLE OF i WITH EMPTY KEY",
    "TYPE RANGE OF i",
  ];

  for (const table of tables) {
    const code = table + " VALUE IS INITIAL";

    for (const statement of [
      `DATA x ${code}.`,
      `DATA: BEGIN OF x, t ${code}, END OF x.`,
      `FORM foo.\n  STATICS x ${code}.\nENDFORM.`,
      `CONSTANTS x ${code}.`,
      inClass(`CLASS-DATA x ${code}.`),
      inClass(`DATA x ${code} READ-ONLY.`),
    ]) {
      it("valid: " + statement, () => {
        expect(run(statement)).to.deep.equal([]);
      });
    }

    it("not valid: TYPES and FIELD-SYMBOLS, " + code, () => {
      expect(run(`TYPES x ${code}.`)).to.deep.equal(["VALUE is not possible in TYPES"]);
      expect(run(inClass(`TYPES x ${code}.`))).to.deep.equal(["VALUE is not possible in TYPES"]);
      expect(run(`FIELD-SYMBOLS <x> ${code}.`)).to.include("VALUE is not possible in FIELD-SYMBOLS");
    });
  }

  it("not valid: component of a structured type", () => {
    expect(run("TYPES: BEGIN OF x, t LIKE STANDARD TABLE OF v WITH EMPTY KEY VALUE IS INITIAL, END OF x."))
      .to.deep.equal(["VALUE is not possible in TYPES"]);
  });

  it("not valid: derived types", () => {
    for (const type of ["TABLE FOR CREATE zroot", "STRUCTURE FOR CREATE zroot", "RESPONSE FOR FAILED zroot"]) {
      expect(run(`DATA x TYPE ${type} VALUE IS INITIAL.`)).to.not.include("parser error");
      expect(run(`TYPES x TYPE ${type}.`)).to.not.include("VALUE is not possible in TYPES");
      expect(run(`TYPES x TYPE ${type} VALUE IS INITIAL.`)).to.include("VALUE is not possible in TYPES");
    }
  });

  it("valid: a key field with the name value, no VALUE", () => {
    expect(run("TYPES x LIKE HASHED TABLE OF s WITH UNIQUE KEY value.")).to.deep.equal([]);
    expect(run("TYPES x LIKE STANDARD TABLE OF value WITH EMPTY KEY.")).to.deep.equal([]);
  });

  it("not valid: parser errors", () => {
    for (const code of [
      "LIKE TABLE OF v VALUE 5",
      "LIKE TABLE OF v VALUE IS INITIAL VALUE IS INITIAL",
      "LIKE v OCCURS 0 VALUE IS INITIAL",
      "LIKE TABLE OF VALUE IS INITIAL",
      "LIKE TABLE OF",
    ]) {
      expect(run(`DATA x ${code}.`), code).to.deep.equal(["parser error"]);
    }
  });

  it("the variable is a table", () => {
    const code = (statement: string) => `DATA x LIKE TABLE OF v VALUE IS INITIAL.\n${statement}`;
    expect(run(code("APPEND 2 TO x."))).to.deep.equal([]);
    expect(run(code("v = x.")).length).to.equal(1);
  });
});
