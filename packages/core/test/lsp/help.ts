import {expect} from "chai";
import {Registry} from "../../src/registry";
import {Help} from "../../src/lsp/help";
import * as LServer from "vscode-languageserver-types";
import {MemoryFile} from "../../src/files/memory_file";
import {DataDefinition} from "../../src/objects";

describe("LSP, help", () => {

  it("first character = DO", () => {
    const file = new MemoryFile("foobar.prog.abap", "DO.");
    const reg = new Registry().addFile(file).parse();

    let help: string;
    for (let i = 0; i < 2; i++) {
      help = Help.find(reg, {uri: file.getFilename()}, LServer.Position.create(0, i));
      expect(help).to.contain("Statement: <a href=\"https://syntax.abaplint.org/#/statement/Do\" target=\"_blank\">Do</a>");
      expect(help).to.contain("Token: Identifier");
    }

    help = Help.find(reg, {uri: file.getFilename()}, LServer.Position.create(0, 2));
    expect(help).to.contain("Statement: <a href=\"https://syntax.abaplint.org/#/statement/Do\" target=\"_blank\">Do</a>");
    expect(help).to.contain("Token: Punctuation");
  });

  it("class", () => {
    const abap = `
CLASS zcl_abapgit_object_pinf DEFINITION.
ENDCLASS.
CLASS zcl_abapgit_object_pinf IMPLEMENTATION.
ENDCLASS.
    `;
    const file = new MemoryFile("zcl_foobar.clas.abap", abap);
    const reg = new Registry().addFile(file).parse();

    const help = Help.find(reg, {uri: file.getFilename()}, LServer.Position.create(0, 2));
    expect(help).to.not.equal(undefined);
  });

  it("CDS", () => {
    const source = `
define view ZAG_UNIT_TEST
  as select from tadir
  association [0..*] to zsdfdsfds as _assoc on _User.BusinessRoleUUID = $projection.BusinessRoleUUID
{
  tadir.pgmid,
  tadir.object,
  tadir.obj_name,
  _assoc
}`;
    const file = new MemoryFile("zag_unit_test.ddls.asddls", source);
    const reg = new Registry().addFile(file).parse();

    const help = Help.find(reg, {uri: file.getFilename()}, LServer.Position.create(0, 2));
    expect(help).to.include("DDLS");
  });

  it("CDS, the parsed data keeps its tree", () => {
    const file = new MemoryFile("zag_unit_test.ddls.asddls", `define view ZAG_UNIT_TEST as select from tadir { tadir.pgmid }`);
    const reg = new Registry().addFile(file).parse();
    const obj = reg.getFirstObject() as DataDefinition;
    expect(obj.getParsedData()?.tree).to.not.equal(undefined);

    const help = Help.find(reg, {uri: file.getFilename()}, LServer.Position.create(0, 2));
    expect(help).to.include("DDLS");
    expect(help).to.not.include(`"tree"`);
    expect(obj.getParsedData()?.tree).to.not.equal(undefined);
  });

});
