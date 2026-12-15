import {expect} from "chai";
import {Registry} from "../../src/registry";
import {Rename} from "../../src/lsp/rename";
import * as LServer from "vscode-languageserver-types";
import {MemoryFile} from "../../src/files/memory_file";
import {ApplyWorkSpaceEdit} from "./_apply_edit";

describe("LSP, rename method", () => {

  it("rename method", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const file = new MemoryFile("foobar.prog.abap", abap);
    const reg = new Registry().addFile(file);
    await reg.parseAsync();

    const result = new Rename(reg).rename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(2, 20),
      newName: "renamed"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS renamed.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD renamed.
  ENDMETHOD.
ENDCLASS.`;
    expect(reg.getFirstObject()?.getFiles()[0]?.getRaw()).to.equal(expected);
  });

  it("interface method, from the definition", async () => {
    const intf = new MemoryFile("zif_foo.intf.abap", `INTERFACE zif_foo PUBLIC.
  METHODS foo.
  DATA attr TYPE i.
ENDINTERFACE.`);
    const clas = new MemoryFile("zcl_foo.clas.abap", `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foo.
    METHODS run.
ENDCLASS.

CLASS zcl_foo IMPLEMENTATION.
  METHOD zif_foo~foo.
  ENDMETHOD.
  METHOD run.
    DATA ref TYPE REF TO zif_foo.
    ref = me.
    ref->foo( ).
    me->zif_foo~foo( ).
    zif_foo~foo( ).
    zif_foo~attr = 2.
    ref->attr = 3.
  ENDMETHOD.
ENDCLASS.`);
    const reg = new Registry().addFiles([intf, clas]);
    await reg.parseAsync();

    const result = new Rename(reg).rename({
      textDocument: {uri: "zif_foo.intf.abap"},
      position: LServer.Position.create(1, 11),
      newName: "bar"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    expect(reg.getFileByName("zif_foo.intf.abap")?.getRaw()).to.equal(`INTERFACE zif_foo PUBLIC.
  METHODS bar.
  DATA attr TYPE i.
ENDINTERFACE.`);
    expect(reg.getFileByName("zcl_foo.clas.abap")?.getRaw()).to.equal(`CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foo.
    METHODS run.
ENDCLASS.

CLASS zcl_foo IMPLEMENTATION.
  METHOD zif_foo~bar.
  ENDMETHOD.
  METHOD run.
    DATA ref TYPE REF TO zif_foo.
    ref = me.
    ref->bar( ).
    me->zif_foo~bar( ).
    zif_foo~bar( ).
    zif_foo~attr = 2.
    ref->attr = 3.
  ENDMETHOD.
ENDCLASS.`);
  });

  it("interface method, from a prefixed call", async () => {
    const intf = new MemoryFile("zif_foo.intf.abap", `INTERFACE zif_foo PUBLIC.
  METHODS foo.
  DATA attr TYPE i.
ENDINTERFACE.`);
    const clas = new MemoryFile("zcl_foo.clas.abap", `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foo.
    METHODS run.
ENDCLASS.

CLASS zcl_foo IMPLEMENTATION.
  METHOD zif_foo~foo.
  ENDMETHOD.
  METHOD run.
    DATA ref TYPE REF TO zif_foo.
    ref = me.
    ref->foo( ).
    me->zif_foo~foo( ).
    zif_foo~foo( ).
    zif_foo~attr = 2.
    ref->attr = 3.
  ENDMETHOD.
ENDCLASS.`);
    const reg = new Registry().addFiles([intf, clas]);
    await reg.parseAsync();

    const prepared = new Rename(reg).prepareRename({
      textDocument: {uri: "zcl_foo.clas.abap"},
      position: LServer.Position.create(13, 18)});
    expect(prepared?.placeholder).to.equal("foo");

    const result = new Rename(reg).rename({
      textDocument: {uri: "zcl_foo.clas.abap"},
      position: LServer.Position.create(13, 18),
      newName: "bar"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    expect(reg.getFileByName("zif_foo.intf.abap")?.getRaw()).to.equal(`INTERFACE zif_foo PUBLIC.
  METHODS bar.
  DATA attr TYPE i.
ENDINTERFACE.`);
    expect(reg.getFileByName("zcl_foo.clas.abap")?.getRaw()).to.equal(`CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foo.
    METHODS run.
ENDCLASS.

CLASS zcl_foo IMPLEMENTATION.
  METHOD zif_foo~bar.
  ENDMETHOD.
  METHOD run.
    DATA ref TYPE REF TO zif_foo.
    ref = me.
    ref->bar( ).
    me->zif_foo~bar( ).
    zif_foo~bar( ).
    zif_foo~attr = 2.
    ref->attr = 3.
  ENDMETHOD.
ENDCLASS.`);
  });

});
