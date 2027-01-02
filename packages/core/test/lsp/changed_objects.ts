import {expect} from "chai";
import * as LServer from "vscode-languageserver-types";
import {Config} from "../../src/config";
import {IRegistry} from "../../src/_iregistry";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {LanguageServer} from "../../src/lsp/language_server";
import {ABAPObject} from "../../src/objects/_abap_object";
import {MacroCall, Unknown} from "../../src/abap/2_statements/statements/_statement";

type Request = (server: LanguageServer) => unknown;

/** the requests reading an ABAP file, position is the name in a method call */
function buildRequests(uri: string, position: LServer.Position): {[name: string]: Request} {
  const textDocument = {uri};
  return {
    "hover": s => s.hover({textDocument, position}),
    "gotoDefinition": s => s.gotoDefinition({textDocument, position}),
    "implementation": s => s.implementation({textDocument, position}),
    "references": s => s.references({textDocument, position}),
    "prepareRename": s => {
      const found = s.prepareRename({textDocument, position});
      return found && {range: found.range, placeholder: found.placeholder};
    },
    "rename": s => s.rename({textDocument, position, newName: "renamed"}),
    "codeLens": s => s.codeLens(textDocument),
    "inlayHints": s => s.inlayHints(textDocument),
    "help": s => s.help(textDocument, position),
    "listDefinitionPositions": s => s.listDefinitionPositions(textDocument),
    "listReadPositions": s => s.listReadPositions(textDocument),
    "listWritePositions": s => s.listWritePositions(textDocument),
    "documentSymbol": s => s.documentSymbol({textDocument}),
    "documentFormatting": s => s.documentFormatting({textDocument}),
    "semanticTokensRange": s => s.semanticTokensRange({textDocument, start: {line: 0, character: 0}, end: {line: 20, character: 0}}),
  };
}

/** the result of the request, it must find something */
function run(request: Request, reg: IRegistry): unknown {
  const result = request(new LanguageServer(reg));
  expect(result).to.not.be.oneOf([undefined, ""]);
  expect(result).to.not.deep.equal([]);
  return result;
}

describe("LSP, objects are changed and not parsed yet", () => {

  const clas = (firstLine: string) => new MemoryFile("zcl_changed.clas.abap", `${firstLine}
CLASS zcl_changed DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv_result) TYPE i RAISING cx_dynamic_check.
ENDCLASS.
CLASS zcl_changed IMPLEMENTATION.
  METHOD run.
    rv_result = 2.
  ENDMETHOD.
ENDCLASS.`);

  const user = new MemoryFile("zuser.prog.abap", `REPORT zuser.
DATA ref TYPE REF TO zcl_changed.
ref = NEW #( ).
DATA(res) = zcl_changed=>run( ).
write res.
FORM foo.
ENDFORM.`);

  const requests = buildRequests(user.getFilename(), {line: 3, character: 26});

  let parsed: IRegistry;
  before(() => {
    parsed = new Registry().addFiles([clas("\n"), user]).parse();
  });

  for (const name of Object.keys(requests)) {
    it(name + ", a used class is changed", () => {
      // not shared, each request must parse the class itself
      const reg = new Registry().addFiles([clas(""), user]).parse();
      // moves the class one line down
      reg.updateFile(clas("\n"));
      expect(run(requests[name], reg)).to.deep.equal(run(requests[name], parsed));

      // the request runs the syntax of the program, the result is kept
      const issues = reg.findIssues().filter(i => i.getKey() === "check_syntax");
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  // the requests that do not run the syntax, the others fail above if they parse only the program
  for (const name of ["documentSymbol", "documentFormatting", "semanticTokensRange"]) {
    it(name + ", the configured macros are used for the changed program", () => {
      const config = Config.getDefault().get();
      config.syntax.globalMacros = ["zmacro"];
      const macro = (parameter: string) => new MemoryFile(user.getFilename(), user.getRaw().replace("write res.", `zmacro ${parameter}.`));

      const reg = new Registry(new Config(JSON.stringify(config))).addFiles([clas(""), macro("before")]).parse();
      reg.updateFile(macro("after"));
      requests[name](new LanguageServer(reg));

      const issues = reg.findIssues().filter(i => i.getKey() === "parser_error");
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }

});

describe("LSP, a dependency is opened", () => {

  const clas = new MemoryFile("zcl_dep.clas.abap", `CLASS zcl_dep DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv_result) TYPE i RAISING cx_dynamic_check.
ENDCLASS.
CLASS zcl_dep IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO zcl_dep.
    ref = NEW #( ).
    DATA(res) = zcl_dep=>run( ).
    write res.
  ENDMETHOD.
ENDCLASS.`);

  const user = new MemoryFile("zuser.prog.abap", `REPORT zuser.
zcl_dep=>run( ).`);

  const requests = buildRequests(clas.getFilename(), {line: 8, character: 26});
  // these leave out the dependencies
  delete requests["implementation"];
  delete requests["help"];

  const openDependency = () => {
    const reg = new Registry().addDependency(clas).addFile(user).parse();
    // the editor does this when the file is opened
    return reg.updateFile(clas);
  };

  let project: IRegistry;
  let opened: IRegistry;
  before(() => {
    project = new Registry().addFiles([clas, user]).parse();
    opened = openDependency();
  });

  for (const name of Object.keys(requests)) {
    it(name + ", same result as in the project", () => {
      expect(run(requests[name], opened)).to.deep.equal(run(requests[name], project));
    });
  }

  it("the diagnostics run first", () => {
    const reg = openDependency();
    new LanguageServer(reg).diagnostics({uri: clas.getFilename()});
    expect(run(requests["hover"], reg)).to.deep.equal(run(requests["hover"], project));
  });

  it("a request for another file runs first", () => {
    const reg = openDependency();
    new LanguageServer(reg).hover({textDocument: {uri: user.getFilename()}, position: {line: 1, character: 2}});
    expect(run(requests["hover"], reg)).to.deep.equal(run(requests["hover"], project));
  });

  it("macros of an include are found", () => {
    const include = new MemoryFile("zdep_macros.prog.abap", `DEFINE zset.
  &1 = 2.
END-OF-DEFINITION.`);
    const prog = new MemoryFile("zdep.prog.abap", `REPORT zdep.
INCLUDE zdep_macros.
FORM bar.
  DATA foo TYPE i.
  zset foo.
ENDFORM.`);
    const reg = new Registry().addDependencies([include, prog]).parse();
    reg.updateFile(prog);
    new LanguageServer(reg).documentSymbol({textDocument: {uri: prog.getFilename()}});

    const statements = (reg.getObject("PROG", "ZDEP") as ABAPObject).getABAPFiles()[0].getStatements().map(s => s.get());
    expect(statements.some(s => s instanceof MacroCall)).to.equal(true);
    expect(statements.some(s => s instanceof Unknown)).to.equal(false);
  });

  it("the procedure bodies of the other dependencies are still skipped", () => {
    const other = new MemoryFile("zcl_other.clas.abap", clas.getRaw().replace(/zcl_dep/g, "zcl_other"));
    const reg = new Registry().addDependencies([clas, other]).parse();
    const count = (name: string) => (reg.getObject("CLAS", name) as ABAPObject).getABAPFiles()[0].getStatements().length;
    const skipped = count("ZCL_DEP");
    expect(count("ZCL_OTHER")).to.equal(skipped);

    reg.updateFile(clas);
    reg.parse();
    // parses all objects again
    reg.setConfig(reg.getConfig());
    reg.parse();
    expect(count("ZCL_DEP")).to.equal(skipped + 4);
    expect(count("ZCL_OTHER")).to.equal(skipped);
  });

});
