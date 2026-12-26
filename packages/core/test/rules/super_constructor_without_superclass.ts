import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {SuperConstructorWithoutSuperclass} from "../../src/rules";
import {testRule, testRuleFix} from "./_utils";

function program(inheriting: string, body: string): string {
  return `
CLASS lcl_super DEFINITION.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.
CLASS lcl_bar DEFINITION${inheriting}.
  PUBLIC SECTION.
    METHODS constructor.
    METHODS run.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
${body}
  ENDMETHOD.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
}

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: program("", ""), cnt: 0},
  {abap: program("", "    super->constructor( )."), cnt: 1, fix: true},
  {abap: program("", "    SUPER->CONSTRUCTOR( )."), cnt: 1, fix: true},
  {abap: program("", "    CALL METHOD super->constructor."), cnt: 1, fix: true},
  {abap: program(" CREATE PRIVATE FINAL", "    super->constructor( )."), cnt: 1, fix: true},
  {abap: program(" INHERITING FROM object", "    super->constructor( )."), cnt: 1, fix: true},
  {abap: program("", "    IF 1 = 2.\n      super->constructor( ).\n    ENDIF."), cnt: 1, fix: true},
  {abap: program("", "*    super->constructor( )."), cnt: 0},
  {abap: program("", "    WRITE 'super->constructor( )'."), cnt: 0},
  {abap: program("", "    me->run( )."), cnt: 0},
  {abap: program(" INHERITING FROM lcl_super", "    super->constructor( )."), cnt: 0},
  {abap: program(" INHERITING FROM zcl_not_found", "    super->constructor( )."), cnt: 0},
];

testRule(tests, SuperConstructorWithoutSuperclass);

const fixes = [
  {
    input: program("", "    super->constructor( ).\n    me->run( )."),
    output: program("", "    \n    me->run( )."),
  },
  {
    input: program("", "    CALL METHOD: super->constructor, me->run."),
    output: program("", "    CALL METHOD: me->run."),
  },
];

testRuleFix(fixes, SuperConstructorWithoutSuperclass);

describe("Rule: super_constructor_without_superclass, several files", () => {
  const implementation = `CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.`;

  async function run(files: {[filename: string]: string}): Promise<string[]> {
    const reg = new Registry();
    for (const filename in files) {
      reg.addFile(new MemoryFile(filename, files[filename]));
    }
    await reg.parseAsync();
    const rule = new SuperConstructorWithoutSuperclass().initialize(reg);
    const ret: string[] = [];
    for (const obj of reg.getObjects()) {
      ret.push(...rule.run(obj).map(i => i.getFilename() + ":" + i.getStart().getRow()));
    }
    return ret;
  }

  it("global class", async () => {
    const issues = await run({"zcl_bar.clas.abap": `CLASS zcl_bar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.
CLASS zcl_bar IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.`});
    expect(issues).to.deep.equal(["zcl_bar.clas.abap:7"]);
  });

  it("definition in another file of the class", async () => {
    const issues = await run({
      "zcl_bar.clas.locals_imp.abap": implementation,
      "zcl_bar.clas.locals_def.abap": `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.`,
    });
    expect(issues).to.deep.equal(["zcl_bar.clas.locals_imp.abap:3"]);
  });

  it("super class in another file of the class", async () => {
    const issues = await run({
      "zcl_bar.clas.locals_imp.abap": implementation,
      "zcl_bar.clas.locals_def.abap": `CLASS lcl_bar DEFINITION INHERITING FROM zcl_super.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.`,
    });
    expect(issues).to.deep.equal([]);
  });

  it("definition not found", async () => {
    const issues = await run({"zinclude.prog.abap": implementation});
    expect(issues).to.deep.equal([]);
  });
});
