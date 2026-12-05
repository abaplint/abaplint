import {expect} from "chai";
import {Registry} from "../src/registry";
import {MemoryFile} from "../src/files/memory_file";
import {CharacterType, ObjectReferenceType, StructureType, TableType, UnknownType, VoidType} from "../src/abap/types/basic";
import {AbstractType} from "../src/abap/types/basic/_abstract_type";
import {Table} from "../src/objects";
import {IRegistry} from "../src/_iregistry";

function xml(type: string, values: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${type}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>${values}</asx:values>
 </asx:abap>
</abapGit>`;
}

function dataElement(name: string, length: number): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".dtel.xml", xml("DTEL", `<DD04V><ROLLNAME>${name}</ROLLNAME><DDLANGUAGE>E</DDLANGUAGE>
<DATATYPE>CHAR</DATATYPE><LENG>${String(length).padStart(6, "0")}</LENG><DDTEXT>text</DDTEXT></DD04V>`));
}

function referenceToClass(name: string, clas: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".dtel.xml", xml("DTEL", `<DD04V><ROLLNAME>${name}</ROLLNAME><DDLANGUAGE>E</DDLANGUAGE>
<DOMNAME>${clas}</DOMNAME><DDTEXT>text</DDTEXT><REFKIND>R</REFKIND><REFTYPE>C</REFTYPE></DD04V>`));
}

function domainDataElement(name: string, domain: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".dtel.xml", xml("DTEL", `<DD04V><ROLLNAME>${name}</ROLLNAME><DDLANGUAGE>E</DDLANGUAGE>
<DOMNAME>${domain}</DOMNAME><DDTEXT>text</DDTEXT><REFKIND>D</REFKIND></DD04V>`));
}

function domain(name: string, length: number): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".doma.xml", xml("DOMA", `<DD01V><DOMNAME>${name}</DOMNAME><DDLANGUAGE>E</DDLANGUAGE>
<DATATYPE>CHAR</DATATYPE><LENG>${String(length).padStart(6, "0")}</LENG><OUTPUTLEN>${String(length).padStart(6, "0")}</OUTPUTLEN>
<DDTEXT>text</DDTEXT></DD01V>`));
}

function table(name: string, rollname: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".tabl.xml", xml("TABL", `<DD02V><TABNAME>${name}</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
<TABCLASS>TRANSP</TABCLASS><DDTEXT>text</DDTEXT><CONTFLAG>A</CONTFLAG></DD02V>
<DD03P_TABLE><DD03P><FIELDNAME>FIELD</FIELDNAME><KEYFLAG>X</KEYFLAG><ROLLNAME>${rollname}</ROLLNAME>
<ADMINFIELD>0</ADMINFIELD><COMPTYPE>E</COMPTYPE></DD03P></DD03P_TABLE>`));
}

function tableType(name: string, rowDataElement: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".ttyp.xml", xml("TTYP", `<DD40V><TYPENAME>${name}</TYPENAME><DDLANGUAGE>E</DDLANGUAGE>
<ROWTYPE>${rowDataElement}</ROWTYPE><ROWKIND>E</ROWKIND><DATATYPE>CHAR</DATATYPE><ACCESSMODE>T</ACCESSMODE><KEYDEF>D</KEYDEF>
<KEYKIND>N</KEYKIND><DDTEXT>text</DDTEXT></DD40V>`));
}

function nestedTable(name: string, tableTypeName: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".tabl.xml", xml("TABL", `<DD02V><TABNAME>${name}</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
<TABCLASS>INTTAB</TABCLASS><DDTEXT>text</DDTEXT><EXCLASS>1</EXCLASS></DD02V>
<DD03P_TABLE><DD03P><FIELDNAME>FIELD</FIELDNAME><ROLLNAME>${tableTypeName}</ROLLNAME><ADMINFIELD>0</ADMINFIELD>
<DATATYPE>TTYP</DATATYPE><COMPTYPE>L</COMPTYPE></DD03P></DD03P_TABLE>`));
}

function structureTable(name: string, structure: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".tabl.xml", xml("TABL", `<DD02V><TABNAME>${name}</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
<TABCLASS>INTTAB</TABCLASS><DDTEXT>text</DDTEXT><EXCLASS>1</EXCLASS></DD02V>
<DD03P_TABLE><DD03P><FIELDNAME>FIELD</FIELDNAME><ROLLNAME>${structure}</ROLLNAME><ADMINFIELD>0</ADMINFIELD>
<DATATYPE>STRU</DATATYPE><COMPTYPE>S</COMPTYPE></DD03P></DD03P_TABLE>`));
}

function view(name: string, table: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".view.xml", xml("VIEW", `<DD25V><VIEWNAME>${name}</VIEWNAME><DDLANGUAGE>E</DDLANGUAGE>
<AGGTYPE>V</AGGTYPE><ROOTTAB>${table}</ROOTTAB><DDTEXT>text</DDTEXT><VIEWCLASS>D</VIEWCLASS></DD25V>
<DD26V_TABLE><DD26V><VIEWNAME>${name}</VIEWNAME><TABNAME>${table}</TABNAME><TABPOS>0001</TABPOS>
<FORTABNAME>${table}</FORTABNAME></DD26V></DD26V_TABLE>
<DD27P_TABLE><DD27P><VIEWNAME>${name}</VIEWNAME><OBJPOS>0001</OBJPOS><VIEWFIELD>FIELD</VIEWFIELD><TABNAME>${table}</TABNAME>
<FIELDNAME>FIELD</FIELDNAME><KEYFLAG>X</KEYFLAG></DD27P></DD27P_TABLE>`));
}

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
    expect(viewField()).to.not.be.instanceOf(CharacterType);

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
    reg.getDDICReferences().addUsing(ztab, {type: "TABL", name: "ZTAB2"});
    reg.getDDICReferences().addUsing(ztab2, {type: "TABL", name: "ZTAB"});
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
