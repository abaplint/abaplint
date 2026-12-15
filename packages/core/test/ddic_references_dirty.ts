import {expect} from "chai";
import {Registry} from "../src/registry";
import {MemoryFile} from "../src/files/memory_file";
import {CharacterType, ObjectReferenceType, StructureType, TableType, UnknownType, VoidType} from "../src/abap/types/basic";
import {AbstractType} from "../src/abap/types/basic/_abstract_type";
import {Table, TableType as TableTypeObject, View} from "../src/objects";
import {IRegistry} from "../src/_iregistry";
import {domaXML, dtelField, dtelRefXML, dtelXML, tablXML, ttypXML, viewXML} from "./objects/rename/_ddic_xml";

const leng = (length: number) => String(length).padStart(6, "0");

const dataElement = (name: string, length: number) =>
  new MemoryFile(name.toLowerCase() + ".dtel.xml", dtelXML(name, `<DATATYPE>CHAR</DATATYPE><LENG>${leng(length)}</LENG>`));

const referenceToClass = (name: string, clas: string) => new MemoryFile(name.toLowerCase() + ".dtel.xml", dtelRefXML(name, clas, "C"));

const domainDataElement = (name: string, domain: string) =>
  new MemoryFile(name.toLowerCase() + ".dtel.xml", dtelXML(name, `<DOMNAME>${domain}</DOMNAME><REFKIND>D</REFKIND>`));

const domain = (name: string, length: number) =>
  new MemoryFile(name.toLowerCase() + ".doma.xml", domaXML(name, `<DATATYPE>CHAR</DATATYPE><LENG>${leng(length)}</LENG>`));

const table = (name: string, rollname: string) =>
  new MemoryFile(name.toLowerCase() + ".tabl.xml", tablXML(name, [dtelField("FIELD", rollname, "<KEYFLAG>X</KEYFLAG>")], "TRANSP"));

const tableType = (name: string, rowDataElement: string) => new MemoryFile(name.toLowerCase() + ".ttyp.xml", ttypXML(name, rowDataElement, "E"));

/** table with one field of a type that is not a data element, comptype L for a table type, S for a structure */
function tableWithField(name: string, rollname: string, datatype: string, comptype: string): MemoryFile {
  const fieldXML = `    <DD03P><FIELDNAME>FIELD</FIELDNAME><ROLLNAME>${rollname}</ROLLNAME><ADMINFIELD>0</ADMINFIELD>` +
    `<DATATYPE>${datatype}</DATATYPE><COMPTYPE>${comptype}</COMPTYPE></DD03P>`;
  return new MemoryFile(name.toLowerCase() + ".tabl.xml", tablXML(name, [fieldXML]));
}
const nestedTable = (name: string, tableTypeName: string) => tableWithField(name, tableTypeName, "TTYP", "L");
const structureTable = (name: string, structure: string) => tableWithField(name, structure, "STRU", "S");

const view = (name: string, table: string) => new MemoryFile(name.toLowerCase() + ".view.xml", viewXML(name, table, "FIELD"));

const clas = (name: string, body = "") => new MemoryFile(name.toLowerCase() + ".clas.abap", `CLASS ${name} DEFINITION PUBLIC.
${body}
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`);

const intf = (name: string) => new MemoryFile(name.toLowerCase() + ".intf.abap", `INTERFACE ${name} PUBLIC.
ENDINTERFACE.`);

const length = (type: AbstractType | undefined) => (type as CharacterType).getLength();
const structure = (reg: IRegistry, name = "ZTAB") => (reg.getObject("TABL", name) as Table).parseType(reg) as StructureType;
const field = (reg: IRegistry) => structure(reg).getComponentByName("FIELD");

describe("DDIC References, cached types follow the objects they were built from", () => {

  it("a table follows a changed domain of its data element", async () => {
    const reg = new Registry().addFiles([domain("ZDOMA", 10), domainDataElement("ZDE", "ZDOMA"), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(10);

    reg.updateFile(domain("ZDOMA", 20));
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(20);
  });

  it("a table follows a data element being added and removed", async () => {
    const reg = new Registry().addFile(table("ZTAB", "ZDE"));
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(UnknownType);

    const file = dataElement("ZDE", 10);
    reg.addFile(file);
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(10);

    reg.removeFile(file);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(UnknownType);
  });

  it("a table follows a domain being added to its data element", async () => {
    // outside the error namespace, a missing domain is void, names are found in any case
    const reg = new Registry().addFiles([domainDataElement("ZDE", "doma_foo"), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(VoidType);

    reg.addFile(domain("DOMA_FOO", 10));
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(10);
  });

  it("a table typed by a data element referencing a class follows the class being added and removed", async () => {
    // outside the error namespace, a missing class is void
    const reg = new Registry().addFiles([referenceToClass("ZDE_REF", "CL_FOO"), table("ZTAB", "ZDE_REF")]);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(VoidType);

    const file = clas("CL_FOO");
    reg.addFile(file);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(ObjectReferenceType);

    reg.removeFile(file);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(VoidType);
  });

  it("a table typed by a data element referencing an interface follows the interface being added", async () => {
    const reg = new Registry().addFiles([referenceToClass("ZDE_REF", "IF_FOO"), table("ZTAB", "ZDE_REF")]);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(VoidType);

    reg.addFile(intf("IF_FOO"));
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(ObjectReferenceType);
  });

  it("a table typed by a data element referencing a class follows the class removed as a dependency", async () => {
    const reg = new Registry().addFiles([referenceToClass("ZREF", "ZCL_FOO"), table("ZTAB", "ZREF")]).addDependency(clas("ZCL_FOO"));
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(ObjectReferenceType);

    reg.removeDependency(reg.getObject("CLAS", "ZCL_FOO")!);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(UnknownType);
  });

  it("a table follows a table type being added", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), nestedTable("ZTAB", "ZTT")]);
    await reg.parseAsync();
    expect(field(reg)).to.be.instanceOf(UnknownType);

    reg.addFile(tableType("ZTT", "ZDE"));
    await reg.parseAsync();
    expect(length((field(reg) as TableType).getRowType())).to.equal(10);
  });

  it("a table follows a data element being added under its table type", async () => {
    const reg = new Registry().addFiles([tableType("ZTT", "ZDE"), nestedTable("ZTAB", "ZTT")]);
    await reg.parseAsync();
    const row = () => (field(reg) as TableType).getRowType();
    expect(row()).to.be.instanceOf(UnknownType);

    reg.addFile(dataElement("ZDE", 10));
    await reg.parseAsync();
    expect(length(row())).to.equal(10);
  });

  it("a table follows a table being added under the view of a field", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), view("ZVIEW", "ZBASE"), structureTable("ZTAB", "ZVIEW")]);
    await reg.parseAsync();
    const viewField = () => (field(reg) as StructureType).getComponentByName("FIELD");
    expect(viewField()).to.be.instanceOf(UnknownType);

    reg.addFile(table("ZBASE", "ZDE"));
    await reg.parseAsync();
    expect(length(viewField())).to.equal(10);
  });

  it("a table follows the data element of its table type", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), tableType("ZTT", "ZDE"), nestedTable("ZTAB", "ZTT")]);
    await reg.parseAsync();
    const row = () => (field(reg) as TableType).getRowType();
    expect(length(row())).to.equal(10);

    reg.updateFile(dataElement("ZDE", 20));
    await reg.parseAsync();
    expect(length(row())).to.equal(20);
  });

  it("a table follows a table being added under the name of the view of a field, the table is looked up first", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZBASE", "ZDE"),
      view("ZSTRU", "ZBASE"), structureTable("ZTAB", "ZSTRU")]);
    await reg.parseAsync();
    const structureField = () => (field(reg) as StructureType).getComponentByName("FIELD");
    expect(length(structureField())).to.equal(10);

    reg.addFile(table("ZSTRU", "ZDE2"));
    await reg.parseAsync();
    expect(length(structureField())).to.equal(20);
  });

  it("an object of another type named like a lookup that found nothing keeps the cached type", async () => {
    // outside the error namespace, a missing domain is void and the table is cached
    const reg = new Registry().addFiles([domainDataElement("ZDE", "doma_foo"), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    const before = structure(reg);
    expect(field(reg)).to.be.instanceOf(VoidType);

    reg.addFile(dataElement("DOMA_FOO", 10));
    await reg.parseAsync();
    expect(structure(reg)).to.equal(before);
  });

  // table types and views cache no type, these pin that their types follow added objects, also if one is cached later
  it("a table type follows a data element being added", async () => {
    const reg = new Registry().addFile(tableType("ZTT", "ZDE"));
    await reg.parseAsync();
    const row = () => ((reg.getObject("TTYP", "ZTT") as TableTypeObject).parseType(reg) as TableType).getRowType();
    expect(row()).to.be.instanceOf(UnknownType);

    reg.addFile(dataElement("ZDE", 10));
    await reg.parseAsync();
    expect(length(row())).to.equal(10);
  });

  it("a view follows a table being added", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), view("ZVIEW", "ZBASE")]);
    await reg.parseAsync();
    const viewField = () => ((reg.getObject("VIEW", "ZVIEW") as View).parseType(reg) as StructureType).getComponentByName("FIELD");
    expect(viewField()).to.be.instanceOf(UnknownType);

    reg.addFile(table("ZBASE", "ZDE"));
    await reg.parseAsync();
    expect(length(viewField())).to.equal(10);
  });

  it("a changed data element sets dirty the tables built with it, and keeps the others", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZTAB", "ZDE"),
      table("ZTAB2", "ZDE2")]);
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(10);
    const before = structure(reg, "ZTAB2");

    reg.updateFile(dataElement("ZDE", 30));
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(30);
    expect(structure(reg, "ZTAB2")).to.equal(before);
  });

  it("a table built again no longer follows the data element it used before", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    reg.updateFile(table("ZTAB", "ZDE2"));
    await reg.parseAsync();
    const before = structure(reg);
    expect(length(field(reg))).to.equal(20);

    reg.updateFile(dataElement("ZDE", 30));
    await reg.parseAsync();
    expect(structure(reg)).to.equal(before);
  });

  it("objects using each other are set dirty once", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), table("ZTAB2", "ZDE")]);
    await reg.parseAsync();
    const ztab = reg.getObject("TABL", "ZTAB")!;
    const ztab2 = reg.getObject("TABL", "ZTAB2")!;
    // eg. tables including each other
    reg.getDDICReferences().addUsing(ztab, {object: ztab2});
    reg.getDDICReferences().addUsing(ztab2, {object: ztab});
    // a cascade without a guard never ends, a test timeout cannot stop a synchronous loop, so stop it here
    const calls: string[] = [];
    for (const obj of [ztab, ztab2]) {
      const setDirty = obj.setDirty.bind(obj);
      obj.setDirty = () => {
        calls.push(obj.getName());
        if (calls.length > 10) {
          throw new Error("setDirty called over and over: " + calls.join(" "));
        }
        setDirty();
      };
    }

    reg.updateFile(dataElement("ZDE", 20));
    expect(calls.sort()).to.deep.equal(["ZTAB", "ZTAB2"]);
    await reg.parseAsync();
    expect(length(field(reg))).to.equal(20);
  });

  it("changed ABAP code keeps the cached types, and ABAP code using a changed table is not set dirty", async () => {
    const prog = (text: string) => new MemoryFile("zprog.prog.abap", `DATA foo TYPE ztab.
WRITE '${text}'.`);
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), prog("a"), clas("ZCL_FOO")]);
    await reg.parseAsync();
    reg.findIssues();
    const before = structure(reg);

    reg.updateFile(prog("b"));
    reg.updateFile(clas("ZCL_FOO", "PUBLIC SECTION. DATA foo TYPE i."));
    await reg.parseAsync();
    expect(structure(reg)).to.equal(before);

    reg.findIssues();
    reg.updateFile(dataElement("ZDE", 20));
    expect(reg.getObject("PROG", "ZPROG")!.isDirty()).to.equal(false);
  });

});
