import {expect} from "chai";
import {ForbiddenAddition, ForbiddenAdditionConf, IForbiddenAddition} from "../../src/rules/forbidden_addition";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {testRule} from "./_utils";

function config(additions: IForbiddenAddition[]): ForbiddenAdditionConf {
  const conf = new ForbiddenAdditionConf();
  conf.additions = additions;
  return conf;
}

const defaultTests = [
  {abap: "parser error", cnt: 0},
  {abap: "INTERFACES zif_foo PARTIALLY IMPLEMENTED.", cnt: 0},
  {abap: "CALL FUNCTION 'ZFOO' IN UPDATE TASK.", cnt: 0},
];

testRule(defaultTests, ForbiddenAddition, undefined, "test forbidden_addition rule, default config");

const partiallyTests = [
  {abap: "parser error", cnt: 0},
  {abap: "INTERFACES zif_foo PARTIALLY IMPLEMENTED.", cnt: 1},
  {abap: "interfaces zif_foo partially implemented.", cnt: 1},
  {abap: "INTERFACES zif_foo\n  PARTIALLY\n    IMPLEMENTED.", cnt: 1},
  {abap: "INTERFACES zif_foo PARTIALLY   IMPLEMENTED.", cnt: 1},
  {abap: "INTERFACES: zif_foo PARTIALLY IMPLEMENTED, zif_bar PARTIALLY IMPLEMENTED, zif_moo.", cnt: 2},
  {abap: "INTERFACES zif_foo.", cnt: 0},
  {abap: "INTERFACES zif_foo ALL METHODS ABSTRACT.", cnt: 0},
  {abap: "* INTERFACES zif_foo PARTIALLY IMPLEMENTED.", cnt: 0},
  {abap: "INTERFACES zif_foo. \" PARTIALLY IMPLEMENTED", cnt: 0},
  {abap: "WRITE 'PARTIALLY IMPLEMENTED'.", cnt: 0},
];

testRule(partiallyTests, ForbiddenAddition, config([{statement: "InterfaceDef", addition: "PARTIALLY IMPLEMENTED"}]),
         "test forbidden_addition rule, PARTIALLY IMPLEMENTED");
testRule(partiallyTests, ForbiddenAddition, config([{statement: "interface_def", addition: " partially   implemented "}]),
         "test forbidden_addition rule, PARTIALLY IMPLEMENTED, other spelling");

const methodTests = [
  {abap: "METHODS foo DEFAULT IGNORE.", cnt: 1},
  {abap: "METHODS foo DEFAULT FAIL.", cnt: 1},
  {abap: "METHODS foo IMPORTING bar TYPE i DEFAULT 2.", cnt: 0},
  {abap: "METHODS ignore IMPORTING default TYPE i DEFAULT 2.", cnt: 0},
  {abap: "METHODS foo RAISING RESUMABLE(cx_static_check).", cnt: 1},
  {abap: "METHODS foo RAISING cx_static_check.", cnt: 0},
  {abap: "METHODS foo FOR EVENT bar OF zcl_moo.", cnt: 1},
  {abap: "METHODS foo IMPORTING VALUE(bar) TYPE i.", cnt: 0},
  {abap: "METHODS foo CHANGING VALUE(bar) TYPE i.", cnt: 1},
  {abap: "METHODS foo CHANGING bar TYPE i.", cnt: 0},
];

testRule(methodTests, ForbiddenAddition, config([
  {statement: "MethodDef", addition: "DEFAULT IGNORE"},
  {statement: "MethodDef", addition: "DEFAULT FAIL"},
  {statement: "MethodDef", addition: "RAISING RESUMABLE"},
  {statement: "MethodDef", addition: "FOR EVENT"},
  {statement: "MethodDef", addition: "CHANGING VALUE("},
]), "test forbidden_addition rule, METHODS");

const identifierTests = [
  {abap: "DATA events TYPE i.", cnt: 0},
  {abap: "events = casting.", cnt: 0},
  {abap: "DATA casting TYPE i.", cnt: 0},
  {abap: "ASSIGN casting TO <fs>.", cnt: 0},
  {abap: "ASSIGN foo TO <fs> CASTING.", cnt: 1},
  {abap: "ASSIGN casting TO <fs> CASTING TYPE HANDLE casting.", cnt: 1},
  {abap: "foo = 'CASTING'.", cnt: 0},
  {abap: "foo = |CASTING|.", cnt: 0},
];

testRule(identifierTests, ForbiddenAddition, config([{statement: "*", addition: "CASTING"}, {statement: "*", addition: "EVENTS"}]),
         "test forbidden_addition rule, identifiers are not additions");

const dashTests = [
  {abap: "CALL METHOD (name) PARAMETER-TABLE tab.", cnt: 1},
  {abap: "CALL METHOD lo->(name) PARAMETER-TABLE tab EXCEPTION-TABLE etab.", cnt: 1},
  {abap: "CALL METHOD lo->run EXPORTING parameter = table.", cnt: 0},
  {abap: "CALL FUNCTION 'ZFOO' PARAMETER-TABLE tab.", cnt: 0},
];

testRule(dashTests, ForbiddenAddition, config([{statement: "Call", addition: "PARAMETER-TABLE"}]),
         "test forbidden_addition rule, PARAMETER-TABLE");

const scopeTests = [
  {abap: "CALL FUNCTION 'ZFOO' IN UPDATE TASK.", cnt: 1},
  {abap: "CALL FUNCTION 'ZFOO' IN BACKGROUND TASK.", cnt: 0},
  {abap: "CALL FUNCTION 'ZFOO' DESTINATION 'NONE'.", cnt: 1},
  {abap: "CALL FUNCTION 'ZFOO'.", cnt: 0},
  {abap: "SET UPDATE TASK LOCAL.", cnt: 0},
  {abap: "SELECT SINGLE * FROM ztab USING CLIENT '000' INTO @DATA(row).", cnt: 1},
  {abap: "SELECT SINGLE * FROM ztab INTO @DATA(row).", cnt: 0},
  {abap: "CATCH BEFORE UNWIND cx_root.", cnt: 1},
  {abap: "CATCH cx_root.", cnt: 0},
];

testRule(scopeTests, ForbiddenAddition, config([
  {statement: "CALL FUNCTION", addition: "IN UPDATE TASK"},
  {statement: "CallFunction", addition: "DESTINATION"},
  {statement: "*", addition: "USING CLIENT"},
  {statement: "Catch", addition: "BEFORE UNWIND"},
]), "test forbidden_addition rule, statement scope");

describe("Rule: forbidden_addition, details", () => {

  function run(filename: string, abap: string, additions: IForbiddenAddition[]) {
    const reg = new Registry().addFile(new MemoryFile(filename, abap)).parse();
    const rule = new ForbiddenAddition();
    rule.setConfig(config(additions));
    return rule.initialize(reg).run(reg.getFirstObject()!);
  }

  it("message and position", () => {
    const issues = run("zfoo.prog.abap", "INTERFACES zif_foo\n  PARTIALLY IMPLEMENTED.",
                       [{statement: "InterfaceDef", addition: "partially implemented"}]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Addition \"partially implemented\" is forbidden in \"InterfaceDef\"");
    expect(issues[0].getKey()).to.equal("forbidden_addition");
    expect(issues[0].getStart().getRow()).to.equal(2);
    expect(issues[0].getStart().getCol()).to.equal(3);
    expect(issues[0].getEnd().getRow()).to.equal(2);
    expect(issues[0].getEnd().getCol()).to.equal(24);
  });

  it("message with reason, every statement", () => {
    const issues = run("zfoo.prog.abap", "ASSIGN foo TO <fs> CASTING.",
                       [{statement: "*", addition: "CASTING", reason: "type the field symbol instead"}]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Addition \"CASTING\" is forbidden: type the field symbol instead");
  });

  it("same addition twice in one statement, two issues", () => {
    const issues = run("zfoo.prog.abap", "METHODS foo IMPORTING VALUE(a) TYPE i VALUE(b) TYPE i.",
                       [{statement: "MethodDef", addition: "VALUE("}]);
    expect(issues.length).to.equal(2);
  });

  it("exclude per entry", () => {
    const additions = [
      {statement: "Assign", addition: "CASTING", exclude: ["\\.testclasses\\.abap$"]},
      {statement: "CallFunction", addition: "DESTINATION"},
    ];
    const abap = "ASSIGN foo TO <fs> CASTING.\nCALL FUNCTION 'ZFOO' DESTINATION 'NONE'.";
    expect(run("zcl_foo.clas.testclasses.abap", abap, additions).length).to.equal(1);
    expect(run("zcl_foo.clas.locals_imp.abap", abap, additions).length).to.equal(2);
  });

  it("unknown statement throws", () => {
    expect(() => run("zfoo.prog.abap", "WRITE 2.", [{statement: "NOT_A_STATEMENT", addition: "FOO"}]))
      .to.throw("forbidden_addition: Unknown statement \"NOT_A_STATEMENT\"");
    expect(() => run("zfoo.prog.abap", "WRITE 2.", [{statement: "INSERT", addition: "FOO"}]))
      .to.throw("forbidden_addition: Unknown statement \"INSERT\"");
    expect(() => run("zfoo.prog.abap", "WRITE 2.", [{statement: "", addition: "FOO"}]))
      .to.throw("forbidden_addition: Unknown statement \"\"");
  });

  it("empty addition throws", () => {
    expect(() => run("zfoo.prog.abap", "WRITE 2.", [{statement: "Write", addition: "  "}]))
      .to.throw("forbidden_addition: Empty addition for statement \"Write\"");
  });

  it("invalid exclude pattern throws", () => {
    expect(() => run("zfoo.prog.abap", "WRITE 2.", [{statement: "Write", addition: "FOO", exclude: ["["]}]))
      .to.throw("forbidden_addition: Invalid regular expression \"[\"");
  });

  it("additions undefined in config", () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "ASSIGN foo TO <fs> CASTING.")).parse();
    const rule = new ForbiddenAddition();
    rule.setConfig({} as ForbiddenAdditionConf);
    expect(rule.initialize(reg).run(reg.getFirstObject()!).length).to.equal(0);
  });

  it("global class", () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC FOR TESTING.
  PUBLIC SECTION.
    INTERFACES zif_foo PARTIALLY IMPLEMENTED.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`;
    const issues = run("zcl_foo.clas.abap", abap, [
      {statement: "InterfaceDef", addition: "PARTIALLY IMPLEMENTED"},
      {statement: "ClassDefinition", addition: "FOR TESTING"}]);
    expect(issues.length).to.equal(2);
  });

});
