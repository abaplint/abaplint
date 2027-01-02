import * as LServer from "vscode-languageserver-types";
import {expect} from "chai";
import {Registry} from "../../src/registry";
import {Implementation} from "../../src/lsp/implementation";
import {MemoryFile} from "../../src/files/memory_file";

describe("LSP, implementation", () => {

  it("not found", () => {
    const file = new MemoryFile("foobar.prog.abap", "WRITE |foobar|.");
    const reg = new Registry().addFile(file).parse();
    const def = new Implementation(reg).find({uri: file.getFilename()}, LServer.Position.create(0, 7));
    expect(def.length).to.equal(0);
  });

  it("PROG, goto INCLUDE", () => {
    const prog1 = new MemoryFile("zprog1.prog.abap", `
      DATA moo TYPE string.
      INCLUDE zprog2.`);
    const prog2 = new MemoryFile("zprog2.prog.abap", `
      WRITE moo.
      WRITE boo.`);

    const reg = new Registry().addFile(prog1).addFile(prog2).parse();
    const def = new Implementation(reg).find({uri: prog1.getFilename()}, LServer.Position.create(2, 16));

    expect(def.length).to.equal(1);
    expect(def[0].uri).to.equal(prog2.getFilename());
  });

  it("goto method implementations", () => {
    const abap = `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS name.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD name.
  ENDMETHOD.
ENDCLASS.`;
    const file = new MemoryFile("zprog.prog.abap", abap);
    const reg = new Registry().addFile(file).parse();

    const def = new Implementation(reg).find({uri: file.getFilename()}, LServer.Position.create(2, 15));

    expect(def.length).to.equal(1);
    expect(def[0].range.start.line).to.equal(5);
  });

  it("PROG, goto FORM from PERFORM", () => {
    const prog1 = new MemoryFile("zprog1.prog.abap", `
      FORM foo.
      ENDFORM.
      START-OF-SELECTION.
        PERFORM foo.`);

    const reg = new Registry().addFile(prog1).parse();
    const impl = new Implementation(reg).find({uri: prog1.getFilename()}, LServer.Position.create(4, 18));

    expect(impl.length).to.equal(1);
  });

  it("method implementation in a class that is changed and not parsed yet", () => {
    const clas = (text: string) => new MemoryFile("zcl_changed.clas.abap", `CLASS zcl_changed DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_changed IMPLEMENTATION.
  METHOD run.
    WRITE '${text}'.
  ENDMETHOD.
ENDCLASS.`);
    const user = new MemoryFile("zuser.prog.abap", `REPORT zuser.
zcl_changed=>run( ).`);
    const reg = new Registry().addFiles([clas("before"), user]).parse();
    reg.updateFile(clas("after"));

    const found = new Implementation(reg).find({uri: user.getFilename()}, LServer.Position.create(1, 14));
    expect(found.length).to.equal(1);
    expect(found[0].uri).to.equal("zcl_changed.clas.abap");
    expect(found[0].range.start.line).to.equal(5);
  });

});