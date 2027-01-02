import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {Class} from "../../../src/objects";
import {Visibility} from "../../../src/abap/4_file_information/visibility";
import {getABAPObjects} from "../../get_abap";
import {TableType, UnknownType, VoidType} from "../../../src/abap/types/basic";
import {IClassDefinition} from "../../../src/abap/types/_class_definition";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {IRegistry} from "../../../src/_iregistry";
import {MemoryFile} from "../../../src/files/memory_file";
import {IdentifierMeta} from "../../../src/abap/types/_typed_identifier";

function run(reg: IRegistry): IClassDefinition | undefined {
  const clas = getABAPObjects(reg)[0] as Class;
  const s = new SyntaxLogic(reg, clas).run().spaghetti;
  const scope = s.getTop().getFirstChild();
  return scope?.findClassDefinition(clas.getName());
}

describe("Types, class_definition", () => {

  it("isFinal, negative", () => {
    const abap = "CLASS zcl_moo DEFINITION PUBLIC CREATE PUBLIC.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def?.isFinal()).to.equal(false);
  });

  it("isFinal, positive", () => {
    const abap = "CLASS zcl_moo DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.isFinal()).to.equal(true);
  });

  it("getImplementing, empty", () => {
    const abap = "CLASS zcl_moo DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getImplementing().length).to.equal(0);
  });

  it("getImplementing, single interface", () => {
    const abap = "CLASS zcl_moo DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  public section.\n" +
      "    interfaces zif_moo.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getImplementing().length).to.equal(1);
    expect(def!.getImplementing()[0].name).to.equal("ZIF_MOO");
    expect(def!.getImplementing()[0].partial).to.equal(false);
  });

  it("method, event handler", () => {
    const abap = "CLASS zcl_moo DEFINITION CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS double_click\n" +
      "      FOR EVENT double_click OF cl_salv_events_table\n" +
      "      IMPORTING !row !column.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "  METHOD double_click.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getMethodDefinitions()).to.not.equal(undefined);
    const pub = def!.getMethodDefinitions()!.getByName("double_click");
    expect(pub).to.not.equal(undefined);
    expect(pub!.isEventHandler()).to.equal(true);
    expect(pub!.getVisibility()).to.equal(Visibility.Public);
    expect(pub!.getParameters().getAll().length).to.equal(2);
  });

  it("method, FOR LOCK, derived signature, entity found", () => {
    const ddls = `
define root view entity zi_lockentity as select from zfoo {
  key field1
}`;
    const abap = `CLASS zcl_moo DEFINITION CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS lock FOR LOCK IMPORTING keys FOR LOCK zi_lockentity.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
  METHOD lock.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry()
      .addFile(new MemoryFile("zi_lockentity.ddls.asddls", ddls))
      .addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const parameters = run(reg)!.getMethodDefinitions().getByName("lock")!.getParameters();

    expect(parameters.getImporting().map(p => p.getName())).to.deep.equal(["keys"]);
    expect(parameters.getImporting()[0].getType()).to.be.instanceof(TableType);
    // "mapped" is not part of the "FOR LOCK" signature
    expect(parameters.getExporting().map(p => p.getName())).to.deep.equal(["failed", "reported"]);
    for (const exporting of parameters.getExporting()) {
      expect(exporting.getType()).to.be.instanceof(VoidType);
    }
  });

  it("method, FOR LOCK, derived signature, entity voided", () => {
    const abap = `CLASS zcl_moo DEFINITION CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS lock FOR LOCK IMPORTING keys FOR LOCK i_lockentity.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
  METHOD lock.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const parameters = run(reg)!.getMethodDefinitions().getByName("lock")!.getParameters();

    expect(parameters.getImporting()[0].getType()).to.be.instanceof(VoidType);
    expect(parameters.getExporting().map(p => p.getName())).to.deep.equal(["failed", "reported"]);
  });

  it("method alias", () => {
    const abap = "CLASS zcl_moo DEFINITION CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    INTERFACES zif_foobar.\n" +
      "    ALIASES: cache_asset FOR zif_foobar~cache_asset.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "  METHOD cache_asset.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    const aliases = def!.getAliases();
    expect(aliases.length).to.equal(1);
    expect(aliases[0].getName()).to.equal("cache_asset");
    expect(aliases[0].getVisibility()).to.equal(Visibility.Public);
    expect(aliases[0].getComponent()).to.equal("zif_foobar~cache_asset");
  });

  it("method, static", () => {
    const abap = "CLASS zcl_moo DEFINITION CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    CLASS-METHODS moo.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "  METHOD moo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getMethodDefinitions()).to.not.equal(undefined);
    const pub = def!.getMethodDefinitions()!.getByName("moo");
    expect(pub).to.not.equal(undefined);
    expect(pub!.getVisibility()).to.equal(Visibility.Public);
    expect(pub!.isStatic()).to.equal(true);
  });

  it("method, local defined type", () => {
    const abap = `
CLASS zcl_moo DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_header,
             field TYPE string,
             value TYPE string,
           END OF ty_header.

    TYPES ty_headers TYPE STANDARD TABLE OF ty_header WITH DEFAULT KEY.

    TYPES: BEGIN OF ty_http,
             headers TYPE ty_headers,
             body    TYPE string,
           END OF ty_http.

    METHODS: moo
      IMPORTING foo TYPE ty_http.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getMethodDefinitions()).to.not.equal(undefined);
    const pub = def!.getMethodDefinitions().getByName("moo");
    expect(pub).to.not.equal(undefined);
    const importing = pub!.getParameters().getImporting();
    expect(importing.length).to.equal(1);
    expect(pub!.getVisibility()).to.equal(Visibility.Public);
    expect(importing[0].getType()).to.not.be.instanceof(UnknownType);
  });

  it("structured constants values", () => {
    const abap = `CLASS zcl_moo DEFINITION CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS:
      BEGIN OF c_instructions,
        drop   TYPE x VALUE '1A',
        select TYPE x VALUE '1B',
      END OF c_instructions.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    const found = def?.getAttributes().findByName("c_instructions");
    expect(found).to.not.equal(undefined);
    const value = found?.getValue();
    expect(value).to.not.equal(undefined);
    expect(typeof value).to.equal("object");
  });

  it("attributes, READ-ONLY gives the meta AttributeReadOnly", () => {
    const abap = `
CLASS zcl_moo DEFINITION.
  PUBLIC SECTION.
    DATA mv_ro TYPE i READ-ONLY.
    DATA mv_ro_first READ-ONLY TYPE string.
    DATA mt_ro TYPE STANDARD TABLE OF i WITH DEFAULT KEY READ-ONLY.
    DATA mt_ro_key TYPE STANDARD TABLE OF i READ-ONLY WITH DEFAULT KEY.
    DATA mt_ro_range TYPE RANGE OF i READ-ONLY.
    DATA ms_ro_derived TYPE STRUCTURE FOR CREATE zentity READ-ONLY.
    CLASS-DATA gv_ro TYPE i READ-ONLY.
    DATA: BEGIN OF ms_ro READ-ONLY,
            field TYPE i,
          END OF ms_ro.
    CLASS-DATA: BEGIN OF gs_ro READ-ONLY,
                  field TYPE i,
                END OF gs_ro.
    DATA mv_rw TYPE i.
    DATA mt_rw TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    DATA mv_text TYPE string VALUE 'READ-ONLY'.
    CLASS-DATA gv_rw TYPE i.
    DATA: BEGIN OF ms_rw,
            field TYPE i,
          END OF ms_rw.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    const attributes = def!.getAttributes();
    for (const name of ["mv_ro", "mv_ro_first", "mt_ro", "mt_ro_key", "mt_ro_range", "ms_ro_derived", "gv_ro", "ms_ro", "gs_ro"]) {
      const found = attributes.findByName(name);
      expect(found, name).to.not.equal(undefined);
      expect(found!.getMeta(), name).to.include(IdentifierMeta.AttributeReadOnly);
      expect(found!.getMeta(), name).to.not.include(IdentifierMeta.ReadOnly);
    }
    for (const name of ["mv_rw", "mt_rw", "mv_text", "gv_rw", "ms_rw"]) {
      const found = attributes.findByName(name);
      expect(found, name).to.not.equal(undefined);
      expect(found!.getMeta(), name).to.not.include(IdentifierMeta.AttributeReadOnly);
    }
  });

  it("method, exceptions", () => {
    const abap = `
CLASS zcl_moo DEFINITION.
  PUBLIC SECTION.
    METHODS moo
      IMPORTING foo TYPE ty_http
    EXCEPTIONS
      HTTP_COMMUNICATION_FAILURE
      HTTP_INVALID_STATE.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getMethodDefinitions()).to.not.equal(undefined);
    const pub = def!.getMethodDefinitions().getByName("moo");
    expect(pub).to.not.equal(undefined);
    expect(pub!.getExceptions().length).to.equal(2);
  });

  it("method, event", () => {
    const abap = `
CLASS zcl_moo DEFINITION.
  PUBLIC SECTION.
    METHODS moo FOR EVENT double_click OF cl_salv_events_table.
ENDCLASS.
CLASS zcl_moo IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_moo.clas.abap", abap)).parse();
    const def = run(reg);
    expect(def).to.not.equal(undefined);
    expect(def!.getMethodDefinitions()).to.not.equal(undefined);
    const pub = def!.getMethodDefinitions().getByName("moo");
    expect(pub).to.not.equal(undefined);
    expect(pub!.getEventName()).to.equal("DOUBLE_CLICK");
    expect(pub!.getEventClass()).to.equal("CL_SALV_EVENTS_TABLE");
  });

});