import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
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
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, read TYPE i, END OF ty.
DATA v TYPE i.
CONSTANTS k5 TYPE i VALUE 5.
${code}`;
  // a parser error is not an issue of the syntax check
  return parses(program) ? runProgram(program).map(i => i.getMessage()) : ["parser error"];
};

const inClass = (code: string) => `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    ${code}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;

const inInterface = (code: string) => `INTERFACE lif.
  ${code}
ENDINTERFACE.`;

describe("syntax.ts, READ-ONLY of a table type defined in the statement", () => {

  const valid = [
    "TYPE STANDARD TABLE OF i READ-ONLY",
    "TYPE TABLE OF i READ-ONLY",
    "TYPE STANDARD TABLE OF i READ-ONLY WITH EMPTY KEY",
    "TYPE STANDARD TABLE OF i READ-ONLY INITIAL SIZE 5",
    "TYPE STANDARD TABLE OF i INITIAL SIZE k5 READ-ONLY",
    "TYPE STANDARD TABLE OF i READ-ONLY VALUE IS INITIAL",
    "TYPE STANDARD TABLE OF i READ-ONLY VALUE IS INITIAL WITH EMPTY KEY INITIAL SIZE 5",
    "TYPE STANDARD TABLE OF i VALUE IS INITIAL READ-ONLY WITH EMPTY KEY",
    "TYPE STANDARD TABLE OF i WITH EMPTY KEY READ-ONLY",
    "TYPE STANDARD TABLE OF i WITH EMPTY KEY READ-ONLY INITIAL SIZE 5",
    "TYPE STANDARD TABLE OF i WITH EMPTY KEY READ-ONLY VALUE IS INITIAL",
    "TYPE STANDARD TABLE OF i WITH EMPTY KEY VALUE IS INITIAL READ-ONLY",
    "TYPE STANDARD TABLE OF i INITIAL SIZE 5 READ-ONLY WITH EMPTY KEY",
    "TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY read READ-ONLY",
    "TYPE SORTED TABLE OF ty READ-ONLY WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY s COMPONENTS b",
    "TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY s COMPONENTS b READ-ONLY INITIAL SIZE 5",
    "TYPE TABLE OF REF TO i READ-ONLY WITH EMPTY KEY",
    "LIKE STANDARD TABLE OF v READ-ONLY WITH EMPTY KEY",
    "LIKE TABLE OF v READ-ONLY INITIAL SIZE 5",
    "LIKE TABLE OF v READ-ONLY VALUE IS INITIAL",
    "LIKE TABLE OF REF TO v READ-ONLY WITH EMPTY KEY",
    "TYPE RANGE OF i READ-ONLY",
    "TYPE RANGE OF i READ-ONLY INITIAL SIZE 5",
    "TYPE RANGE OF i READ-ONLY VALUE IS INITIAL",
    "TYPE RANGE OF i VALUE IS INITIAL READ-ONLY INITIAL SIZE 5",
    "LIKE RANGE OF v READ-ONLY INITIAL SIZE 5",
  ];

  for (const code of valid) {
    it("attribute: " + code, () => {
      for (const statement of ["DATA", "CLASS-DATA"]) {
        expect(run(inClass(`${statement} foo ${code}.`)), statement).to.deep.equal([]);
        expect(run(inInterface(`${statement} foo ${code}.`)), statement).to.deep.equal([]);
      }
    });

    it("cannot be changed outside of the class: " + code, () => {
      const message = `"foo" cannot be modified, it is readonly outside of its class`;
      expect(run(inClass(`DATA foo ${code}.`) + "\nDATA ref TYPE REF TO lcl.\nCLEAR ref->foo.")).to.deep.equal([message]);
      expect(run(inClass(`CLASS-DATA foo ${code}.`) + "\nCLEAR lcl=>foo.")).to.deep.equal([message]);
      expect(run(inInterface(`DATA foo ${code}.`) + "\nDATA ref TYPE REF TO lif.\nCLEAR ref->foo.")).to.deep.equal([message]);
    });

    it("not valid in TYPES, CONSTANTS, STATICS and FIELD-SYMBOLS: " + code, () => {
      expect(run(`TYPES foo ${code}.`)).to.include("READ-ONLY is not possible in TYPES");
      expect(run(inClass(`TYPES foo ${code}.`))).to.include("READ-ONLY is not possible in TYPES");
      expect(run(`TYPES: BEGIN OF foo, t ${code}, END OF foo.`)).to.include("READ-ONLY is not possible in TYPES");
      expect(run(`FORM foo.\n  STATICS bar ${code}.\nENDFORM.`)).to.deep.equal(["READ-ONLY is not possible in STATICS"]);
      expect(run(`FIELD-SYMBOLS <foo> ${code}.`)).to.include("READ-ONLY is not possible in FIELD-SYMBOLS");
      expect(run(`CONSTANTS foo ${code}.`)).to.include("READ-ONLY is not possible in CONSTANTS");
    });
  }

  it("not valid: twice, between the keys, in front of TYPE", () => {
    for (const code of [
      "TYPE STANDARD TABLE OF i READ-ONLY READ-ONLY",
      "TYPE STANDARD TABLE OF i READ-ONLY WITH EMPTY KEY READ-ONLY",
      "TYPE STANDARD TABLE OF i WITH EMPTY KEY READ-ONLY READ-ONLY",
      "TYPE STANDARD TABLE OF i READ-ONLY INITIAL SIZE 5 READ-ONLY",
      "LIKE TABLE OF v READ-ONLY READ-ONLY",
      "LIKE RANGE OF v READ-ONLY VALUE IS INITIAL READ-ONLY",
      "TYPE TABLE FOR CREATE zentity READ-ONLY READ-ONLY",
      "TYPE STRUCTURE FOR CREATE zentity READ-ONLY VALUE IS INITIAL READ-ONLY",
      "TYPE SORTED TABLE OF ty WITH UNIQUE KEY a READ-ONLY WITH NON-UNIQUE SORTED KEY s COMPONENTS b",
      "TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a READ-ONLY b",
      "TYPE STANDARD TABLE READ-ONLY OF i WITH EMPTY KEY",
      "READ-ONLY TYPE STANDARD TABLE OF i WITH EMPTY KEY",
    ]) {
      expect(run(inClass(`DATA foo ${code}.`)), code).to.deep.equal(["parser error"]);
      expect(run(inClass(`CLASS-DATA foo ${code}.`)), code).to.deep.equal(["parser error"]);
    }
  });

  it("derived types", () => {
    const zentity = "TYPE TABLE FOR READ RESULT zentity";
    expect(parses(inClass(`DATA foo ${zentity} READ-ONLY VALUE IS INITIAL.`))).to.equal(true);
    expect(run(`TYPES foo ${zentity}.`)).to.not.include("READ-ONLY is not possible in TYPES");
    expect(run(`TYPES foo ${zentity} READ-ONLY.`)).to.include("READ-ONLY is not possible in TYPES");
    expect(run("TYPES foo TYPE STRUCTURE FOR CREATE zentity READ-ONLY.")).to.include("READ-ONLY is not possible in TYPES");
  });

  it("not valid: a sorted table without a key", () => {
    expect(run(inClass("DATA foo TYPE SORTED TABLE OF i READ-ONLY.")).length).to.equal(1);
  });

  it("the key behind READ-ONLY is used", () => {
    const code = (statement: string) => inClass("DATA foo TYPE SORTED TABLE OF ty READ-ONLY WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY s COMPONENTS b.")
      + `\nDATA ref TYPE REF TO lcl.\nDATA row TYPE ty.\n${statement}`;
    expect(run(code("LOOP AT ref->foo INTO row USING KEY s.\nENDLOOP."))).to.deep.equal([]);
    expect(run(code("READ TABLE ref->foo INTO row WITH TABLE KEY a = 2."))).to.deep.equal([]);
    expect(run(inClass("DATA foo TYPE HASHED TABLE OF ty READ-ONLY WITH NON-UNIQUE KEY a.")))
      .to.include("HASHED tables cannot have NON-UNIQUE key");
  });

});
