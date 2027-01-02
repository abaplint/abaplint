import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

type Position = "class" | "method" | "form" | "structure";

const abap = (position: Position, code: string) => {
  const at = (p: Position) => p === position ? `CONSTANTS x ${code}.` : "";
  return `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             a TYPE i,
             b TYPE i,
           END OF ty.
    TYPES tt TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    CONSTANTS k5 TYPE i VALUE 5.
    CLASS-DATA v TYPE i.
    ${at("class")}
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${at("method")}
  ENDMETHOD.
ENDCLASS.
FORM foo.
  TYPES: BEGIN OF ty,
           a TYPE i,
           b TYPE i,
         END OF ty.
  TYPES tt TYPE STANDARD TABLE OF i WITH EMPTY KEY.
  CONSTANTS k5 TYPE i VALUE 5.
  DATA v TYPE i.
  ${at("form")}
  ${position === "structure" ? `CONSTANTS: BEGIN OF x, t ${code}, END OF x.` : ""}
ENDFORM.`;
};

const parses = (code: string): boolean => {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
  const [file] = (reg.getFirstObject() as ABAPObject).getABAPFiles();
  return file.getStatements().some(s => s.get() instanceof Unknown) === false;
};

const run = (position: Position, code: string) => {
  const program = abap(position, code);
  // a parser error is not an issue of the syntax check
  return parses(program) ? runProgram(program).map(i => i.getMessage()) : ["parser error"];
};

const everywhere: Position[] = ["class", "method", "form", "structure"];

describe("syntax.ts, CONSTANTS with a table type defined in the statement", () => {

  const valid = [
    "TYPE STANDARD TABLE OF i WITH EMPTY KEY VALUE IS INITIAL",
    "TYPE TABLE OF i VALUE IS INITIAL",
    "TYPE STANDARD TABLE OF i VALUE IS INITIAL",
    "TYPE SORTED TABLE OF i WITH NON-UNIQUE KEY table_line VALUE IS INITIAL",
    "TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line VALUE IS INITIAL",
    "TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY s COMPONENTS b VALUE IS INITIAL",
    "TYPE TABLE OF REF TO lcl VALUE IS INITIAL",
    "TYPE TABLE OF tt VALUE IS INITIAL",
    "TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE 5 VALUE IS INITIAL",
    "TYPE STANDARD TABLE OF i INITIAL SIZE k5 VALUE IS INITIAL",
    "TYPE RANGE OF i VALUE IS INITIAL",
    "TYPE RANGE OF i INITIAL SIZE 5 VALUE IS INITIAL",
    "LIKE RANGE OF v VALUE IS INITIAL",
    "LIKE TABLE OF v VALUE IS INITIAL",
    "LIKE TABLE OF v INITIAL SIZE 5 VALUE IS INITIAL",
    "LIKE STANDARD TABLE OF v WITH EMPTY KEY VALUE IS INITIAL",
    "LIKE HASHED TABLE OF v WITH UNIQUE KEY table_line VALUE IS INITIAL",
    "LIKE TABLE OF REF TO v VALUE IS INITIAL",
    "TYPE tt VALUE IS INITIAL",
  ];
  for (const position of everywhere) {
    for (const code of valid) {
      it(`valid, ${position}: ${code}`, () => {
        expect(run(position, code)).to.deep.equal([]);
      });
    }
  }

  const missing = "VALUE missing in expression";
  const twice = "VALUE IS INITIAL can only be specified once";
  const generic = "CONSTANTS definition cannot be generic, ";
  const header = "CONSTANTS cannot have a header line, ";
  const invalid: [string, string][] = [
    ["TYPE STANDARD TABLE OF i WITH EMPTY KEY", missing],
    ["TYPE TABLE OF i", missing],
    ["TYPE RANGE OF i", missing],
    ["LIKE TABLE OF v", missing],
    ["TYPE TABLE OF i VALUE IS INITIAL VALUE IS INITIAL", twice],
    ["LIKE RANGE OF v VALUE IS INITIAL VALUE IS INITIAL", twice],
    ["TYPE SORTED TABLE OF i VALUE IS INITIAL", generic],
    ["TYPE HASHED TABLE OF i VALUE IS INITIAL", generic],
    ["TYPE ANY TABLE OF i VALUE IS INITIAL", generic],
    ["TYPE INDEX TABLE OF i VALUE IS INITIAL", generic],
    ["TYPE ANY TABLE VALUE IS INITIAL", generic],
    ["LIKE ANY TABLE OF v VALUE IS INITIAL", generic],
    ["TYPE STANDARD TABLE OF i WITH HEADER LINE VALUE IS INITIAL", header],
    ["LIKE TABLE OF v WITH HEADER LINE VALUE IS INITIAL", header],
    ["TYPE RANGE OF i WITH HEADER LINE VALUE IS INITIAL", header],
    ["TYPE HASHED TABLE OF i WITH NON-UNIQUE KEY table_line VALUE IS INITIAL", "HASHED tables cannot have NON-UNIQUE key"],
    ["TYPE STANDARD TABLE OF i INITIAL SIZE v VALUE IS INITIAL", "VALUE, v is not a constant"],
  ];
  for (const position of everywhere) {
    for (const [code, message] of invalid) {
      it(`not valid, ${position}: ${code}`, () => {
        const name = message.endsWith(", ") ? position === "structure" ? "t" : "x" : "";
        expect(run(position, code)).to.deep.equal([message + name]);
      });
    }
  }

  it("not valid, a literal behind VALUE", () => {
    expect(run("form", "TYPE TABLE OF i VALUE 5")).to.deep.equal(["parser error"]);
    expect(run("form", "LIKE TABLE OF v VALUE 5")).to.deep.equal(["parser error"]);
  });

  it("OCCURS, only outside of classes", () => {
    for (const code of ["TYPE i OCCURS 0 VALUE IS INITIAL", "LIKE v OCCURS 0 VALUE IS INITIAL"]) {
      expect(run("form", code)).to.deep.equal([]);
      expect(run("class", code)).to.deep.equal(["OCCURS is not supported in the OO context"]);
      expect(run("method", code)).to.deep.equal(["OCCURS is not supported in the OO context"]);
    }
    expect(run("form", "TYPE i OCCURS 0")).to.deep.equal([missing]);
    expect(run("form", "TYPE i OCCURS 0 WITH HEADER LINE VALUE IS INITIAL")).to.deep.equal([header + "x"]);
  });

  it("the constant is a table, it can be read but not changed", () => {
    const code = (statement: string) => `
CONSTANTS x TYPE STANDARD TABLE OF i WITH EMPTY KEY VALUE IS INITIAL.
DATA row TYPE i.
${statement}`;
    expect(runProgram(code("LOOP AT x INTO row.\nENDLOOP."))).to.deep.equal([]);
    expect(runProgram(code("APPEND 2 TO x.")).length).to.equal(1);
    expect(runProgram(code("row = x.")).length).to.equal(1);
  });
});
