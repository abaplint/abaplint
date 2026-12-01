import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src";
import {FindGlobalDefinitions} from "../../src/abap/5_syntax/global_definitions/find_global_definitions";
import {Class, Interface} from "../../src/objects";
import {CharacterType} from "../../src/abap/types/basic";
import {IRegistry} from "../../src/_iregistry";

function intf(name: string, body: string): MemoryFile {
  return new MemoryFile(name + ".intf.abap", `INTERFACE ${name} PUBLIC.
${body}
ENDINTERFACE.`);
}

function constant(reg: IRegistry, type: "INTF" | "CLAS", objName: string, name: string) {
  const obj = reg.getObject(type, objName.toUpperCase()) as Interface | Class;
  const def = obj.getDefinition();
  expect(def, objName + " definition").to.not.equal(undefined);
  const found = def!.getAttributes().findByName(name);
  expect(found, objName + "=>" + name).to.not.equal(undefined);
  return found!;
}


describe("FindGlobalDefinitions", () => {

  it("Count untyped constants from interface", async () => {
    const abap = `
INTERFACE if_gobal PUBLIC.
  CONSTANTS field TYPE if_other=>id VALUE '1234'.
ENDINTERFACE.`;

    const files = [new MemoryFile("if_gobal.intf.abap", abap)];

    const reg = await new Registry().addFiles(files).parseAsync();
    const obj = reg.getFirstObject();

    const found = new FindGlobalDefinitions(reg).countUntyped(obj as Interface);
    expect(found).to.equal(1);
  });

  it("parse and count", async () => {
    const abap = `
CLASS cl_hello DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_initial_ts TYPE string VALUE \`""\`. "#EC NOTEXT
    DATA mv_initial_date TYPE string VALUE \`""\`. "#EC NOTEXT
    DATA mv_initial_time TYPE string VALUE \`""\`. "#EC NOTEXT

    TYPES:
      BEGIN OF name_mapping,
        abap TYPE abap_compname,
        json TYPE string,
      END OF name_mapping.
ENDCLASS.

CLASS cl_hello IMPLEMENTATION.
ENDCLASS.`;

    const files = [new MemoryFile("cl_hello.clas.abap", abap)];

    const reg = await new Registry().addFiles(files).parseAsync();
    new FindGlobalDefinitions(reg).run();
  });

  it("cyclic class and type pool", async () => {
    const abap = `
CLASS cl_abap_typedescr DEFINITION PUBLIC ABSTRACT CREATE PUBLIC .
  PUBLIC SECTION.
    METHODS get_property
      IMPORTING
        !p_property_kind TYPE abap_typepropkind
      RETURNING
        VALUE(p_value)   TYPE REF TO data.
ENDCLASS.

CLASS cl_abap_typedescr IMPLEMENTATION.
ENDCLASS.`;

    const typ = `TYPE-POOL abap.
TYPES:
  BEGIN OF abap_func_parmbind,
    kind      TYPE i,
    name      TYPE abap_parmname,
  END OF abap_func_parmbind.
CONSTANTS abap_func_exporting TYPE abap_func_parmbind-kind VALUE 10.`;

    const files = [
      new MemoryFile("cl_abap_typedescr.clas.abap", abap),
      new MemoryFile("abap.type.abap", typ),
    ];

    const reg = await new Registry().addFiles(files).parseAsync();
    new FindGlobalDefinitions(reg).run();
  });

  // the referenced object sorts before and after the referencing one, the definitions are built in name order
  for (const [from, to] of [["zif_b", "zif_a"], ["zif_a", "zif_b"]]) {
    it(`constant VALUE from constant of other interface, ${from} references ${to}`, async () => {
      const files = [
        intf(from, `CONSTANTS x2 TYPE string VALUE ${to}=>x1.`),
        intf(to, `CONSTANTS x1 TYPE string VALUE 'u'.`),
      ];
      const reg = await new Registry().addFiles(files).parseAsync();
      expect(constant(reg, "INTF", from, "X2").getValue()).to.equal("'u'");
    });

    it(`constant LENGTH from constant of other interface, ${from} references ${to}`, async () => {
      const files = [
        intf(from, `CONSTANTS x2 TYPE c LENGTH ${to}=>x1 VALUE 'a'.`),
        intf(to, `CONSTANTS x1 TYPE i VALUE 5.`),
      ];
      const reg = await new Registry().addFiles(files).parseAsync();
      const type = constant(reg, "INTF", from, "X2").getType();
      expect(type).to.be.instanceOf(CharacterType);
      expect((type as CharacterType).getLength()).to.equal(5);
    });
  }

  it("constant VALUE from constant of a class sorting after it", async () => {
    const files = [
      new MemoryFile("zcl_a.clas.abap", `CLASS zcl_a DEFINITION PUBLIC.
  PUBLIC SECTION.
    CONSTANTS x2 TYPE i VALUE zcl_b=>x1.
ENDCLASS.
CLASS zcl_a IMPLEMENTATION.
ENDCLASS.`),
      new MemoryFile("zcl_b.clas.abap", `CLASS zcl_b DEFINITION PUBLIC.
  PUBLIC SECTION.
    CONSTANTS x1 TYPE i VALUE 2147483647.
ENDCLASS.
CLASS zcl_b IMPLEMENTATION.
ENDCLASS.`),
    ];
    const reg = await new Registry().addFiles(files).parseAsync();
    expect(constant(reg, "CLAS", "zcl_a", "X2").getValue()).to.equal("2147483647");
  });

  it("constant VALUE through a chain of interfaces, each sorting after the one referencing it", async () => {
    const files = [
      intf("zif_a", `CONSTANTS x TYPE string VALUE zif_b=>x.`),
      intf("zif_b", `CONSTANTS x TYPE string VALUE zif_c=>x.`),
      intf("zif_c", `CONSTANTS x TYPE string VALUE zif_d=>x.`),
      intf("zif_d", `CONSTANTS x TYPE string VALUE 'end'.`),
    ];
    const reg = await new Registry().addFiles(files).parseAsync();
    for (const name of ["zif_a", "zif_b", "zif_c", "zif_d"]) {
      expect(constant(reg, "INTF", name, "X").getValue(), name).to.equal("'end'");
    }
  });

  it("constant VALUE from a structured constant of an interface sorting after it", async () => {
    const files = [
      intf("zif_a", `CONSTANTS x TYPE string VALUE zif_b=>struc-comp.`),
      intf("zif_b", `CONSTANTS: BEGIN OF struc,
    comp TYPE string VALUE 'c',
  END OF struc.`),
    ];
    const reg = await new Registry().addFiles(files).parseAsync();
    expect(constant(reg, "INTF", "zif_a", "X").getValue()).to.equal("'c'");
  });

  it("constant VALUE IS INITIAL referenced from another interface, no value and no endless passes", async () => {
    const files = [
      intf("zif_a", `CONSTANTS x TYPE string VALUE zif_b=>x.`),
      intf("zif_b", `CONSTANTS x TYPE string VALUE IS INITIAL.`),
    ];
    const reg = await new Registry().addFiles(files).parseAsync();
    expect(constant(reg, "INTF", "zif_a", "X").getValue()).to.equal(undefined);
  });

});