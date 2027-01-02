import {expect} from "chai";
import * as LServer from "vscode-languageserver-types";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {Highlight} from "../../../src/lsp/highlight";
import {InlayHints} from "../../../src/lsp/inlay_hints";
import {References} from "../../../src/lsp/references";
import {Rename} from "../../../src/lsp/rename";
import {ApplyWorkSpaceEdit} from "../../lsp/_apply_edit";

const filename = "zfoobar.prog.abap";

const inMethod = (statement: string, returning = "r") => `REPORT zfoobar.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING a TYPE i b TYPE i RETURNING VALUE(${returning}) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    ${statement}
  ENDMETHOD.
ENDCLASS.`;

const STATEMENT_ROW = 7;
const KEYWORD = {textDocument: {uri: filename}, position: LServer.Position.create(STATEMENT_ROW, 5)};
const PARAMETER_COLUMN = inMethod("").split("\n")[3].indexOf("VALUE(") + "VALUE(".length;
const PARAMETER = {textDocument: {uri: filename}, position: LServer.Position.create(3, PARAMETER_COLUMN)};

function parse(code: string): Registry {
  const reg = new Registry();
  reg.addFile(new MemoryFile(filename, code)).parse();
  return reg;
}

/** the data references of the statement, as "type token -> resolved" */
function run(statement: string, returning?: string): string[] {
  const reg = parse(inMethod(statement, returning));
  const result = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run();
  expect(result.issues.map(i => i.getMessage())).to.deep.equal([]);

  const found: string[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    for (const r of node.getData().references) {
      if (r.position.getStart().getRow() === STATEMENT_ROW + 1
          && (r.referenceType === ReferenceType.DataReadReference || r.referenceType === ReferenceType.DataWriteReference)) {
        found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()}`);
      }
    }
    node.getChildren().forEach(collect);
  };
  collect(result.spaghetti.getTop());
  return found.sort();
}

describe("syntax, references of RETURN with an expression", () => {

  const tests: {statement: string, expected: string[]}[] = [
    {statement: "RETURN a + b.", expected: ["Read From a -> a", "Read From b -> b", "Write To RETURN -> r"]},
    {statement: "RETURN 2.", expected: ["Write To RETURN -> r"]},
    {statement: "RETURN r + a.", expected: ["Read From a -> a", "Read From r -> r", "Write To RETURN -> r"]},
    {statement: "RETURN lcl=>m( a = 1 b = b ).", expected: ["Read From b -> b", "Write To RETURN -> r"]},
    {statement: "RETURN.", expected: []},
  ];
  for (const t of tests) {
    it(t.statement, () => {
      expect(run(t.statement)).to.deep.equal(t.expected);
    });
  }

  it("parameter named return", () => {
    expect(run("RETURN return + a.", "return")).to.deep.equal([
      "Read From a -> a", "Read From return -> return", "Write To RETURN -> return"]);
  });

  it("find references of the parameter, the keyword is one of them", () => {
    const found = new References(parse(inMethod("RETURN a + b."))).references(PARAMETER);
    expect(found.map(f => [f.range.start.line, f.range.start.character])).to.deep.include([STATEMENT_ROW, 4]);
    expect(found.map(f => [f.range.start.line, f.range.start.character])).to.not.deep.include([STATEMENT_ROW, 11]);
  });

  it("rename the parameter, the keyword and the expression are kept", () => {
    const reg = parse(inMethod("RETURN a + r."));
    const edit = new Rename(reg).rename({...PARAMETER, newName: "result"});
    expect(edit).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(edit!);
    expect(reg.getFirstObject()?.getFiles()[0]?.getRaw()).to.equal(inMethod("RETURN a + result.", "result"));
  });

  it("rename at the keyword is not possible", () => {
    expect(new Rename(parse(inMethod("RETURN a + b."))).prepareRename(KEYWORD)).to.equal(undefined);
  });

  it("the keyword is not highlighted as a written variable, and has no type hint", () => {
    const reg = parse(inMethod("RETURN a + b."));
    expect(new Highlight(reg).listWritePositions({uri: filename})).to.deep.equal([]);
    expect(new Highlight(reg).listReadPositions({uri: filename}).length).to.equal(2);
    expect(new InlayHints(reg).list({uri: filename})).to.deep.equal([]);
  });

});
