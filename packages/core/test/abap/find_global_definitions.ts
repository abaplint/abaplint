import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src";
import {FindGlobalDefinitions} from "../../src/abap/5_syntax/global_definitions/find_global_definitions";
import {Class, Interface} from "../../src/objects";
import {IFile} from "../../src/files/_ifile";
import {IRegistry} from "../../src/_iregistry";
import {VoidType} from "../../src/abap/types/basic";


const intf = (name: string, body: string): IFile => new MemoryFile(name + ".intf.abap", `INTERFACE ${name} PUBLIC.
${body}
ENDINTERFACE.`);

const clas = (name: string, body: string, inheriting = ""): IFile => new MemoryFile(name + ".clas.abap", `CLASS ${name} DEFINITION PUBLIC ${inheriting}.
  PUBLIC SECTION.
${body}
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`);

const definition = (reg: IRegistry, name: string) =>
  (reg.getObject(name.startsWith("zif") ? "INTF" : "CLAS", name) as Class | Interface).getDefinition();

/** the type as text, of a type in the class or interface */
const typeOf = (reg: IRegistry, name: string, type: string) =>
  definition(reg, name)?.getTypeDefinitions().getByName(type)?.getType().toText(0);

/** parses the files, returns the registry and the names of the definitions in the sequence they were built */
async function parse(files: IFile[]) {
  const reg = new Registry().addFiles(files);
  const built: string[] = [];
  for (const o of reg.getObjects()) {
    const obj = o as Class;
    const original = obj.setDefinition.bind(obj);
    obj.setDefinition = def => {
      built.push(obj.getName().toLowerCase());
      original(def);
    };
  }
  await reg.parseAsync();
  return {reg, built};
}

describe("FindGlobalDefinitions", () => {

  it("constant in interface, type not found", async () => {
    const abap = `
INTERFACE if_gobal PUBLIC.
  CONSTANTS field TYPE if_other=>id VALUE '1234'.
ENDINTERFACE.`;

    const files = [new MemoryFile("if_gobal.intf.abap", abap)];

    const reg = await new Registry().addFiles(files).parseAsync();
    const constant = (reg.getFirstObject() as Interface).getDefinition()?.getAttributes().getConstants()[0];
    expect(constant?.getType()).to.be.instanceOf(VoidType);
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

  it("a chain is built once, each definition after the one it reads", async () => {
    const {reg, built} = await parse([
      intf("zif_a", "TYPES ty TYPE zif_b=>ty."),
      intf("zif_b", "TYPES ty TYPE zif_c=>ty."),
      intf("zif_c", "TYPES ty TYPE i."),
    ]);
    expect(typeOf(reg, "zif_a", "ty")).to.equal("```i```");
    expect(built).to.deep.equal(["zif_c", "zif_b", "zif_a"]);
  });

  it("a type found via the super classes is built once", async () => {
    const {reg, built} = await parse([
      clas("zcl_a", "TYPES ty TYPE ty_top.", "INHERITING FROM zcl_b"),
      clas("zcl_b", "", "INHERITING FROM zcl_c"),
      clas("zcl_c", "TYPES ty_top TYPE i."),
    ]);
    expect(typeOf(reg, "zcl_a", "ty")).to.equal("```i```");
    expect(built).to.deep.equal(["zcl_c", "zcl_b", "zcl_a"]);
  });

  it("a type that does not exist does not build the definition again", async () => {
    const {built} = await parse([intf("zif_a", "TYPES ty TYPE zif_missing=>ty."), intf("zif_b", "TYPES ty TYPE zif_a=>ty.")]);
    expect(built).to.deep.equal(["zif_a", "zif_b"]);
  });

  it("a reference to an object does not read its definition, two referencing each other are built once", async () => {
    const {built} = await parse([
      clas("zcl_a", "DATA ref TYPE REF TO zcl_b."),
      clas("zcl_b", "DATA ref TYPE REF TO zcl_a."),
    ]);
    expect(built).to.deep.equal(["zcl_a", "zcl_b"]);
  });

  it("a definition reading its own types", async () => {
    const {reg} = await parse([
      intf("zif_a", "TYPES ty1 TYPE i.\nTYPES ty2 TYPE zif_a=>ty1."),
      clas("zcl_a", "TYPES ty1 TYPE i.\nTYPES ty2 TYPE zcl_a=>ty1."),
    ]);
    expect(typeOf(reg, "zif_a", "ty2")).to.equal("```i```");
    expect(typeOf(reg, "zcl_a", "ty2")).to.equal("```i```");
  });

  it("a cycle, and a definition reading it, the other definitions are built once", async () => {
    const {reg, built} = await parse([
      intf("zif_a", "TYPES ty1 TYPE i.\nTYPES ty2 TYPE zif_b=>ty."),
      intf("zif_b", "TYPES ty TYPE zif_a=>ty1."),
      intf("zif_c", "TYPES ty TYPE zif_a=>ty2."),
      intf("zif_d", "TYPES ty TYPE i."),
    ]);
    expect(typeOf(reg, "zif_a", "ty2")).to.equal("```i```");
    expect(typeOf(reg, "zif_b", "ty")).to.equal("```i```");
    expect(typeOf(reg, "zif_c", "ty")).to.equal("```i```");
    expect(built.filter(b => b === "zif_d").length).to.equal(1);
  });

  // the first name is built first, the types must not depend on that
  for (const [user, used] of [["zif_a", "zif_b"], ["zif_b", "zif_a"]]) {
    it(`a cycle is built until the types do not change, ${user} implements ${used}`, async () => {
      const {reg, built} = await parse([
        intf(user, `  INTERFACES ${used}.
  TYPES ty0 TYPE i.
  TYPES ty1 TYPE ${used}=>ty0.
  TYPES ty2 TYPE ${user}=>ty1.
  CONSTANTS c TYPE ${used}=>ty1 VALUE '1'.`),
        intf(used, `  TYPES ty0 TYPE ${user}=>ty0.
  TYPES ty1 TYPE ${user}=>ty0.`),
      ]);
      expect(typeOf(reg, user, "ty1")).to.equal("```i```");
      expect(typeOf(reg, user, "ty2")).to.equal("```i```");
      expect(definition(reg, user)?.getAttributes().getConstants()[0].getType().toText(0)).to.equal("```i```");
      expect(typeOf(reg, used, "ty1")).to.equal("```i```");
      expect(built.length).to.be.lessThan(10);
    });
  }

  it("a chain longer than the nesting limit", async () => {
    const files: IFile[] = [];
    for (let i = 100; i < 220; i++) {
      files.push(intf("zif_" + i, `TYPES ty TYPE ${i === 219 ? "i" : `zif_${i + 1}=>ty`}.`));
    }
    const {reg, built} = await parse(files);
    expect(built[0]).to.equal("zif_149");
    expect(typeOf(reg, "zif_100", "ty")).to.equal("```i```");
  });

  it("a changed definition is built again, with the definitions that were not changed", async () => {
    const {reg, built} = await parse([intf("zif_a", "TYPES ty TYPE zif_b=>ty."), intf("zif_b", "TYPES ty TYPE i.")]);
    built.length = 0;
    reg.updateFile(intf("zif_a", "TYPES other TYPE zif_b=>ty."));
    await reg.parseAsync();
    expect(built).to.deep.equal(["zif_a"]);
    expect(typeOf(reg, "zif_a", "other")).to.equal("```i```");
  });

  const undefinedCases: {title: string, file: IFile}[] = [
    {title: "class without file", file: new MemoryFile("zcl_a.clas.xml", "<a></a>")},
    {title: "class that is not finished", file: new MemoryFile("zcl_a.clas.abap", "CLASS zcl_a DEFINITION PUBLIC.")},
    {title: "class file with an interface", file: new MemoryFile("zcl_a.clas.abap", "INTERFACE zcl_a PUBLIC.\nENDINTERFACE.")},
    {title: "interface file with a class", file: new MemoryFile("zif_a.intf.abap", "CLASS zif_a DEFINITION PUBLIC.\nENDCLASS.")},
    {title: "interface with an interface that is not found", file: intf("zif_a", "INTERFACES zif_missing.")},
  ];
  for (const c of undefinedCases) {
    it("no definition, " + c.title, async () => {
      const {reg, built} = await parse([c.file]);
      expect(built.length).to.equal(1);
      expect((reg.getFirstObject() as Class | Interface).getDefinition()).to.equal(undefined);
    });
  }

});
