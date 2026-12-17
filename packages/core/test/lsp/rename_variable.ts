import {expect} from "chai";
import {Registry} from "../../src/registry";
import {Rename} from "../../src/lsp/rename";
import * as LServer from "vscode-languageserver-types";
import {MemoryFile} from "../../src/files/memory_file";
import {ApplyWorkSpaceEdit} from "./_apply_edit";

describe("LSP, rename variable", () => {

  it("bad position", async () => {
    const file = new MemoryFile("foobar.prog.abap", "WRITE 'hello'.");
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    const rename = new Rename(reg);

    const result = rename.prepareRename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(0, 1)});
    expect(result).to.equal(undefined);
  });

  it("DATA", async () => {
    const file = new MemoryFile("foobar.prog.abap", "DATA foobar TYPE i.");
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    const rename = new Rename(reg);

    const result = rename.prepareRename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(0, 8)});

    expect(result).to.not.equal(undefined);
    expect(result?.placeholder).to.equal("foobar");
  });

  it("simple", async () => {
    const abap = `DATA foo TYPE i.
WRITE foo.`;
    const file = new MemoryFile("foobar.prog.abap", abap);
    const reg = new Registry().addFile(file);
    await reg.parseAsync();

    const result = new Rename(reg).rename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(0, 7),
      newName: "bar"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    const expected = `DATA bar TYPE i.
WRITE bar.`;
    expect(reg.getFirstObject()?.getFiles()[0]?.getRaw()).to.equal(expected);
  });

  it("method parameter", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo
      IMPORTING val TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    WRITE val.
  ENDMETHOD.
ENDCLASS.`;
    const file = new MemoryFile("foobar.prog.abap", abap);
    const reg = new Registry().addFile(file);
    await reg.parseAsync();

    const result = new Rename(reg).rename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(3, 17),
      newName: "renamed"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo
      IMPORTING renamed TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    WRITE renamed.
  ENDMETHOD.
ENDCLASS.`;
    expect(reg.getFirstObject()?.getFiles()[0]?.getRaw()).to.equal(expected);
  });

  it("prepare rename of escaped parameter", async () => {
    const file = new MemoryFile("foobar.prog.abap", `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo
      IMPORTING !val TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    WRITE val.
  ENDMETHOD.
ENDCLASS.`);
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    const rename = new Rename(reg);

    const result = rename.prepareRename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(3, 18)});

    expect(result).to.not.equal(undefined);
    expect(result?.placeholder).to.equal("val");
  });

  it("rename method parameter, named parameter in call is renamed", async () => {
    const abap = `CLASS lcl_lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING iv_bar TYPE i.
ENDCLASS.

CLASS lcl_lcl IMPLEMENTATION.
  METHOD foo.
    WRITE iv_bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl_lcl=>foo( iv_bar = 2 ).`;
    const file = new MemoryFile("foobar.prog.abap", abap);
    const reg = new Registry().addFile(file);
    await reg.parseAsync();

    const result = new Rename(reg).rename({
      textDocument: {uri: file.getFilename()},
      position: LServer.Position.create(7, 10),
      newName: "renamed"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    const expected = `CLASS lcl_lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING renamed TYPE i.
ENDCLASS.

CLASS lcl_lcl IMPLEMENTATION.
  METHOD foo.
    WRITE renamed.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl_lcl=>foo( renamed = 2 ).`;
    expect(reg.getFirstObject()?.getFiles()[0]?.getRaw()).to.equal(expected);
  });

  it("interface attribute, from a prefixed access", async () => {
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
      position: LServer.Position.create(15, 14)});
    expect(prepared?.placeholder).to.equal("attr");

    const result = new Rename(reg).rename({
      textDocument: {uri: "zcl_foo.clas.abap"},
      position: LServer.Position.create(15, 14),
      newName: "bar"});
    expect(result).to.not.equal(undefined);
    new ApplyWorkSpaceEdit(reg).apply(result!);
    await reg.parseAsync();

    expect(reg.getFileByName("zif_foo.intf.abap")?.getRaw()).to.equal(`INTERFACE zif_foo PUBLIC.
  METHODS foo.
  DATA bar TYPE i.
ENDINTERFACE.`);
    expect(reg.getFileByName("zcl_foo.clas.abap")?.getRaw()).to.equal(`CLASS zcl_foo DEFINITION PUBLIC.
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
    zif_foo~bar = 2.
    ref->bar = 3.
  ENDMETHOD.
ENDCLASS.`);
  });

});
