import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Config} from "../../../src/config";
import {MemoryFile} from "../../../src/files/memory_file";
import {getABAPObjects} from "../../get_abap";

// the default errorNamespace plus LTC_, the test classes of the examples are local names; null keeps the default
const namespace = "^(Z|Y|LCL_|LTC_|TY_|LIF_)";

function run(files: {filename: string, contents: string}[], errorNamespace: string | null = namespace): string[] {
  const reg = new Registry();
  for (const f of files) {
    reg.addFile(new MemoryFile(f.filename, f.contents));
  }
  if (errorNamespace !== null) {
    const config = reg.getConfig().get();
    config.syntax.errorNamespace = errorNamespace;
    reg.setConfig(new Config(JSON.stringify(config)));
  }
  reg.parse();
  const ret: string[] = [];
  for (const obj of getABAPObjects(reg)) {
    for (const issue of new SyntaxLogic(reg, obj).run().issues) {
      ret.push(issue.getFilename() + ":" + issue.getStart().getRow() + ": " + issue.getMessage());
    }
  }
  return ret;
}

const message = (name: string) => `CLASS ${name} DEFINITION DEFERRED does not have a CLASS ${name} DEFINITION statement`;

const main = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`;

const testclasses = `CLASS ltc_kept DEFINITION FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.
CLASS ltc_kept IMPLEMENTATION.
  METHOD test.
  ENDMETHOD.
ENDCLASS.`;

function runClass(localsImp: string, tests: string | undefined = testclasses, errorNamespace?: string): string[] {
  const files = [
    {filename: "zcl_foo.clas.abap", contents: main},
    {filename: "zcl_foo.clas.locals_imp.abap", contents: localsImp},
  ];
  if (tests !== undefined) {
    files.push({filename: "zcl_foo.clas.testclasses.abap", contents: tests});
  }
  return run(files, errorNamespace);
}

describe("syntax, local CLASS DEFINITION DEFERRED without its definition", () => {

  it("class pool, deferred in locals_imp, one of the two not defined anywhere, also named in FRIENDS", () => {
    const issues = runClass(`CLASS ltc_kept DEFINITION DEFERRED.
CLASS ltc_removed DEFINITION DEFERRED.
CLASS lcl_helper DEFINITION FINAL CREATE PUBLIC FRIENDS ltc_kept ltc_removed.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.`);
    expect(issues).to.deep.equal(["zcl_foo.clas.locals_imp.abap:2: " + message("LTC_REMOVED")]);
  });

  it("class pool, no testclasses include at all", () => {
    const issues = runClass(`CLASS lcl_gone DEFINITION DEFERRED.
CLASS lcl_helper DEFINITION FRIENDS lcl_gone.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.`, undefined);
    expect(issues).to.deep.equal(["zcl_foo.clas.locals_imp.abap:1: " + message("LCL_GONE")]);
  });

  it("program, deferred without definition", () => {
    const issues = run([{filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS lcl_missing DEFINITION DEFERRED.
DATA ref TYPE REF TO lcl_missing.`}]);
    expect(issues).to.deep.equal(["zfoo.prog.abap:2: " + message("LCL_MISSING")]);
  });

  it("program, deferred in an include, no definition in the program", () => {
    const issues = run([
      {filename: "zfoo.prog.abap", contents: `REPORT zfoo.
INCLUDE zfoo_def.`},
      {filename: "zfoo_def.prog.abap", contents: `CLASS lcl_missing DEFINITION DEFERRED.`},
      {filename: "zfoo_def.prog.xml", contents: includeXml("ZFOO_DEF")},
    ]);
    expect(issues).to.deep.equal(["zfoo_def.prog.abap:1: " + message("LCL_MISSING")]);
  });

  it("default errorNamespace, lcl_ is reported", () => {
    const issues = run([{filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS lcl_missing DEFINITION DEFERRED.`}], null);
    expect(issues).to.deep.equal(["zfoo.prog.abap:2: " + message("LCL_MISSING")]);
  });

  it("ok, default errorNamespace, ltc_ is outside it and void", () => {
    const issues = run([{filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS ltc_missing DEFINITION DEFERRED.`}], null);
    expect(issues).to.deep.equal([]);
  });

  it("ok, deferred then defined in the same file", () => {
    const issues = runClass(`CLASS lcl_later DEFINITION DEFERRED.
CLASS lcl_helper DEFINITION FRIENDS lcl_later.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.
CLASS lcl_later DEFINITION.
ENDCLASS.
CLASS lcl_later IMPLEMENTATION.
ENDCLASS.`);
    expect(issues).to.deep.equal([]);
  });

  it("ok, deferred in locals_imp, defined in testclasses, named in FRIENDS", () => {
    const issues = runClass(`CLASS ltc_kept DEFINITION DEFERRED.
CLASS lcl_helper DEFINITION FINAL CREATE PUBLIC FRIENDS ltc_kept.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.`);
    expect(issues).to.deep.equal([]);
  });

  it("ok, deferred in testclasses, defined in locals_imp", () => {
    const issues = runClass(`CLASS lcl_helper DEFINITION.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.`, `CLASS lcl_helper DEFINITION DEFERRED.
${testclasses}`);
    expect(issues).to.deep.equal([]);
  });

  it("ok, DEFERRED PUBLIC", () => {
    const issues = run([{filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS zcl_global DEFINITION DEFERRED PUBLIC.`}]);
    expect(issues).to.deep.equal([]);
  });

  it("ok, a global class of the repository", () => {
    const issues = run([
      {filename: "zcl_foo.clas.abap", contents: main},
      {filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS zcl_foo DEFINITION DEFERRED.`},
    ]);
    expect(issues).to.deep.equal([]);
  });

  it("ok, a void global class", () => {
    const issues = runClass(`CLASS cl_gui_alv_grid DEFINITION DEFERRED.
CLASS lcl_helper DEFINITION.
  PUBLIC SECTION.
    DATA grid TYPE REF TO cl_gui_alv_grid.
ENDCLASS.
CLASS lcl_helper IMPLEMENTATION.
ENDCLASS.`);
    expect(issues).to.deep.equal([]);
  });

  it("ok, program, defined in an include", () => {
    const issues = run([
      {filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS lcl_app DEFINITION DEFERRED.
DATA app TYPE REF TO lcl_app.
INCLUDE zfoo_cls.`},
      {filename: "zfoo_cls.prog.abap", contents: `CLASS lcl_app DEFINITION.
ENDCLASS.
CLASS lcl_app IMPLEMENTATION.
ENDCLASS.`},
      {filename: "zfoo_cls.prog.xml", contents: includeXml("ZFOO_CLS")},
    ]);
    expect(issues).to.deep.equal([]);
  });

  it("ok, program, deferred in an include, defined in the main program", () => {
    const issues = run([
      {filename: "zfoo.prog.abap", contents: `REPORT zfoo.
INCLUDE zfoo_def.
CLASS lcl_app DEFINITION.
ENDCLASS.
CLASS lcl_app IMPLEMENTATION.
ENDCLASS.`},
      {filename: "zfoo_def.prog.abap", contents: `CLASS lcl_app DEFINITION DEFERRED.`},
      {filename: "zfoo_def.prog.xml", contents: includeXml("ZFOO_DEF")},
    ]);
    expect(issues).to.deep.equal([]);
  });

  it("ok, program with an include that is not in the repository", () => {
    const issues = run([{filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS lcl_app DEFINITION DEFERRED.
INCLUDE zfoo_unknown IF FOUND.`}]);
    expect(issues).to.deep.equal([]);
  });

});

function includeXml(name: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>${name}</NAME>
    <SUBC>I</SUBC>
    <RLOAD>E</RLOAD>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`;
}
