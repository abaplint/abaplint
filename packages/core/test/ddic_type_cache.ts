import {expect} from "chai";
import {Registry} from "../src/registry";
import {MemoryFile} from "../src/files/memory_file";
import {Config} from "../src/config";
import {Version} from "../src/version";
import {CharacterType, IntegerType, ObjectReferenceType, StructureType, TableType, UnknownType, VoidType} from "../src/abap/types/basic";
import {AbstractType} from "../src/abap/types/basic/_abstract_type";
import {DataDefinition, Table} from "../src/objects";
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

function table(name: string, rollname: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".tabl.xml", xml("TABL", `<DD02V><TABNAME>${name}</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
<TABCLASS>TRANSP</TABCLASS><DDTEXT>text</DDTEXT><CONTFLAG>A</CONTFLAG></DD02V>
<DD03P_TABLE><DD03P><FIELDNAME>FIELD</FIELDNAME><KEYFLAG>X</KEYFLAG><ROLLNAME>${rollname}</ROLLNAME>
<ADMINFIELD>0</ADMINFIELD><COMPTYPE>E</COMPTYPE></DD03P></DD03P_TABLE>`));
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

function view(name: string, table: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".view.xml", xml("VIEW", `<DD25V><VIEWNAME>${name}</VIEWNAME><DDLANGUAGE>E</DDLANGUAGE>
<AGGTYPE>V</AGGTYPE><ROOTTAB>${table}</ROOTTAB><DDTEXT>text</DDTEXT><VIEWCLASS>D</VIEWCLASS></DD25V>
<DD26V_TABLE><DD26V><VIEWNAME>${name}</VIEWNAME><TABNAME>${table}</TABNAME><TABPOS>0001</TABPOS>
<FORTABNAME>${table}</FORTABNAME></DD26V></DD26V_TABLE>
<DD27P_TABLE><DD27P><VIEWNAME>${name}</VIEWNAME><OBJPOS>0001</OBJPOS><VIEWFIELD>FIELD</VIEWFIELD><TABNAME>${table}</TABNAME>
<FIELDNAME>FIELD</FIELDNAME><KEYFLAG>X</KEYFLAG></DD27P></DD27P_TABLE>`));
}

const clas = (name: string) => new MemoryFile(name.toLowerCase() + ".clas.abap", `CLASS ${name} DEFINITION PUBLIC.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`);

const intf = (name: string) => new MemoryFile(name.toLowerCase() + ".intf.abap", `INTERFACE ${name} PUBLIC.
ENDINTERFACE.`);
const length = (type: AbstractType | undefined) => (type as CharacterType).getLength();

const field = (reg: IRegistry) => (reg.getObject("TABL", "ZTAB") as Table).parseType(reg) as StructureType;
const element = (reg: IRegistry, view: string, name: string) =>
  ((reg.getObject("DDLS", view) as DataDefinition).parseType(reg) as StructureType).getComponentByName(name);

describe("DDIC type cache, resolved types follow the objects they are built from", () => {

  it("a table and a view on it follow a changed data element", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"),
      new MemoryFile("zi_tab.ddls.asddls", "define view entity zi_tab as select from ztab { key ztab.field }")]);
    await reg.parseAsync();
    expect((field(reg).getComponentByName("FIELD") as CharacterType).getLength()).to.equal(10);
    expect((element(reg, "ZI_TAB", "field") as CharacterType).getLength()).to.equal(10);

    reg.updateFile(dataElement("ZDE", 20));
    await reg.parseAsync();
    expect((field(reg).getComponentByName("FIELD") as CharacterType).getLength()).to.equal(20);
    expect((element(reg, "ZI_TAB", "field") as CharacterType).getLength()).to.equal(20);
  });

  it("a view follows a changed view it selects from", async () => {
    const text = (type: string) => `define view entity zi_base with parameters p : ${type} as select from t000 { $parameters.p as f }`;
    const source = (type: string) => new MemoryFile("zi_base.ddls.asddls", text(type));
    const reg = new Registry().addFiles([source("abap.char(10)"),
      new MemoryFile("zi_top.ddls.asddls", "define view entity zi_top as select from zi_base { zi_base.f }")]);
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "f")).to.be.instanceOf(CharacterType);

    reg.updateFile(source("abap.int4"));
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "f")).to.be.instanceOf(IntegerType);
  });

  it("a view follows an added and a removed table", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10),
      new MemoryFile("zi_tab.ddls.asddls", "define view entity zi_tab as select from ztab { key ztab.field }")]);
    await reg.parseAsync();
    expect(element(reg, "ZI_TAB", "field")).to.be.instanceOf(UnknownType);

    const tabl = table("ZTAB", "ZDE");
    reg.addFile(tabl);
    await reg.parseAsync();
    expect(element(reg, "ZI_TAB", "field")).to.be.instanceOf(CharacterType);

    reg.removeFile(tabl);
    await reg.parseAsync();
    expect(element(reg, "ZI_TAB", "field")).to.be.instanceOf(UnknownType);
  });

  it("a table typed by a data element referencing a class follows the class being added and removed", async () => {
    // outside the error namespace, a missing class is void
    const reg = new Registry().addFiles([referenceToClass("ZDE_REF", "CL_FOO"), table("ZTAB", "ZDE_REF")]);
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(VoidType);

    const file = clas("CL_FOO");
    reg.addFile(file);
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(ObjectReferenceType);

    reg.removeFile(file);
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(VoidType);
  });

  it("a table typed by a data element referencing an interface follows the interface being added", async () => {
    const reg = new Registry().addFiles([referenceToClass("ZDE_REF", "IF_FOO"), table("ZTAB", "ZDE_REF")]);
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(VoidType);

    reg.addFile(intf("IF_FOO"));
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(ObjectReferenceType);
  });

  it("a table follows a changed domain of its data element", async () => {
    const reg = new Registry().addFiles([domain("ZDOMA", 10), domainDataElement("ZDE", "ZDOMA"), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    expect(length(field(reg).getComponentByName("FIELD"))).to.equal(10);

    reg.updateFile(domain("ZDOMA", 20));
    await reg.parseAsync();
    expect(length(field(reg).getComponentByName("FIELD"))).to.equal(20);
  });

  it("a table follows a changed table type of a field", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20),
      tableType("ZTT", "ZDE"), nestedTable("ZTAB", "ZTT")]);
    await reg.parseAsync();
    const row = () => (field(reg).getComponentByName("FIELD") as TableType).getRowType();
    expect(length(row())).to.equal(10);

    reg.updateFile(tableType("ZTT", "ZDE2"));
    await reg.parseAsync();
    expect(length(row())).to.equal(20);
  });

  it("a CDS view follows a changed DDIC view it selects from", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZTAB", "ZDE"),
      table("ZTAB2", "ZDE2"), view("ZVIEW", "ZTAB"),
      new MemoryFile("zi_view.ddls.asddls", "define view entity zi_view as select from zview { key zview.field }")]);
    await reg.parseAsync();
    expect(length(element(reg, "ZI_VIEW", "field"))).to.equal(10);

    reg.updateFile(view("ZVIEW", "ZTAB2"));
    await reg.parseAsync();
    expect(length(element(reg, "ZI_VIEW", "field"))).to.equal(20);
  });

  it("a view follows a source view that gets its source file later, and loses it again", async () => {
    const top = new MemoryFile("zi_top.ddls.asddls", "define view entity zi_top as select from zi_base { zi_base.f }");
    const xmlFile = new MemoryFile("zi_base.ddls.xml", xml("DDLS", `<DDLS><DDLNAME>ZI_BASE</DDLNAME><DDLANGUAGE>E</DDLANGUAGE>
<DDTEXT>base</DDTEXT><SOURCE_TYPE>W</SOURCE_TYPE></DDLS>`));
    const text = "define view entity zi_base with parameters p : abap.int4 as select from t000 { $parameters.p as f }";
    const source = new MemoryFile("zi_base.ddls.asddls", text);
    const reg = new Registry().addFiles([top, xmlFile]);
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "f")).to.not.be.instanceOf(IntegerType);

    reg.addFile(source);
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "f")).to.be.instanceOf(IntegerType);

    reg.removeFile(source);
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "f")).to.not.be.instanceOf(IntegerType);
  });

  it("a view kept across clear() no longer sees the cleared table", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"),
      new MemoryFile("zi_tab.ddls.asddls", "define view entity zi_tab as select from ztab { key ztab.field }")]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZI_TAB") as DataDefinition;
    const type = () => (ddls.parseType(reg) as StructureType).getComponentByName("field");
    expect(type()).to.be.instanceOf(CharacterType);

    reg.clear();
    expect(type()).to.be.instanceOf(UnknownType);
  });

  it("a table follows a changed error namespace", async () => {
    const reg = new Registry().addFile(table("ZTAB", "ZMISSING"));
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(UnknownType);

    const conf = Config.getDefault(Version.v750).get();
    conf.syntax.errorNamespace = "^(Y)";
    reg.setConfig(new Config(JSON.stringify(conf)));
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(VoidType);
  });

  it("changed ABAP code keeps the resolved types, also a changed class", async () => {
    const prog = (text: string) => new MemoryFile("zprog.prog.abap", `WRITE '${text}'.`);
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), prog("a"), clas("ZCL_FOO")]);
    await reg.parseAsync();
    const before = field(reg);

    reg.updateFile(prog("b"));
    reg.updateFile(new MemoryFile("zcl_foo.clas.abap", `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    DATA foo TYPE i.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`));
    await reg.parseAsync();
    expect(field(reg)).to.equal(before);
  });

  it("a view follows the domain of the data element of a table it selects from", async () => {
    const reg = new Registry().addFiles([domain("ZDOMA", 10), domainDataElement("ZDE", "ZDOMA"), table("ZTAB", "ZDE"),
      new MemoryFile("zi_tab.ddls.asddls", "define view entity zi_tab as select from ztab { key ztab.field }")]);
    await reg.parseAsync();
    expect(length(element(reg, "ZI_TAB", "field"))).to.equal(10);

    reg.updateFile(domain("ZDOMA", 20));
    await reg.parseAsync();
    expect(length(element(reg, "ZI_TAB", "field"))).to.equal(20);
  });

  it("a table follows the data element of its table type", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), tableType("ZTTYP", "ZDE"), nestedTable("ZTAB", "ZTTYP")]);
    await reg.parseAsync();
    const row = () => (field(reg).getComponentByName("FIELD") as TableType).getRowType();
    expect(length(row())).to.equal(10);

    reg.updateFile(dataElement("ZDE", 20));
    await reg.parseAsync();
    expect(length(row())).to.equal(20);
  });

  it("a CDS view follows the data element of a table of the DDIC view it selects from", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), view("ZVIEW", "ZTAB"),
      new MemoryFile("zi_view.ddls.asddls", "define view entity zi_view as select from zview { key zview.field }")]);
    await reg.parseAsync();
    expect(length(element(reg, "ZI_VIEW", "field"))).to.equal(10);

    reg.updateFile(dataElement("ZDE", 20));
    await reg.parseAsync();
    expect(length(element(reg, "ZI_VIEW", "field"))).to.equal(20);
  });

  it("a view follows the data element of a CDS simple type of its parameter", async () => {
    // the table has another data element, the simple type is the only way from the view to ZDE
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 5), table("ZTAB", "ZDE2"),
      new MemoryFile("zsimple.drty.acds", "define type zsimple : zde"),
      new MemoryFile("zi_params.ddls.asddls", `define view entity zi_params with parameters p_simple : zsimple
  as select from ztab { key ztab.field, $parameters.p_simple as simple }`)]);
    await reg.parseAsync();
    expect(length(element(reg, "ZI_PARAMS", "simple"))).to.equal(10);

    reg.updateFile(dataElement("ZDE", 20));
    await reg.parseAsync();
    expect(length(element(reg, "ZI_PARAMS", "simple"))).to.equal(20);
  });

  it("a table typed by a data element referencing a class follows the class losing its source file", async () => {
    const reg = new Registry().addFiles([referenceToClass("ZREF", "ZCL_FOO"), table("ZTAB", "ZREF"), clas("ZCL_FOO"),
      new MemoryFile("zcl_foo.clas.xml", xml("CLAS", "<VSEOCLASS><CLSNAME>ZCL_FOO</CLSNAME></VSEOCLASS>"))]);
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(ObjectReferenceType);

    reg.removeFile(clas("ZCL_FOO"));
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.not.be.instanceOf(ObjectReferenceType);
  });

  it("a table typed by a data element referencing a class follows the class removed as a dependency", async () => {
    const reg = new Registry().addFiles([referenceToClass("ZREF", "ZCL_FOO"), table("ZTAB", "ZREF")]).addDependency(clas("ZCL_FOO"));
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(ObjectReferenceType);

    reg.removeDependency(reg.getObject("CLAS", "ZCL_FOO")!);
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.not.be.instanceOf(ObjectReferenceType);
  });

  it("a view follows a changed CDS simple type of its parameter", async () => {
    const simple = (len: number) => new MemoryFile("zsimple.drty.acds", `define type zsimple : abap.char(${len})`);
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), simple(3),
      new MemoryFile("zi_params.ddls.asddls", `define view entity zi_params with parameters p_simple : zsimple
  as select from ztab { key ztab.field, $parameters.p_simple as simple }`)]);
    await reg.parseAsync();
    expect(length(element(reg, "ZI_PARAMS", "simple"))).to.equal(3);

    reg.updateFile(simple(5));
    await reg.parseAsync();
    expect(length(element(reg, "ZI_PARAMS", "simple"))).to.equal(5);
  });

  it("a view follows a view that gets the SQL view name it selects from, and loses it again", async () => {
    const classic = (sqlViewName: string) => new MemoryFile("zi_classic.ddls.asddls", `@AbapCatalog.sqlViewName: '${sqlViewName}'
define view zi_classic as select from ztab { key field }`);
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), classic("ZSQLOLD"),
      new MemoryFile("zi_top.ddls.asddls", "define view entity zi_top as select from zsqlnew { key zsqlnew.field }")]);
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "field")).to.not.be.instanceOf(CharacterType);

    reg.updateFile(classic("ZSQLNEW"));
    await reg.parseAsync();
    expect(length(element(reg, "ZI_TOP", "field"))).to.equal(10);

    reg.updateFile(classic("ZSQLOLD"));
    await reg.parseAsync();
    expect(element(reg, "ZI_TOP", "field")).to.not.be.instanceOf(CharacterType);
  });

  it("a changed data element keeps the types built without it", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZTAB", "ZDE"),
      table("ZTAB2", "ZDE2")]);
    await reg.parseAsync();
    const other = () => (reg.getObject("TABL", "ZTAB2") as Table).parseType(reg);
    const before = other();

    reg.updateFile(dataElement("ZDE", 30));
    await reg.parseAsync();
    expect((field(reg).getComponentByName("FIELD") as CharacterType).getLength()).to.equal(30);
    expect(other()).to.equal(before);
  });

  it("a table built again no longer follows the data element it used before", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    reg.updateFile(table("ZTAB", "ZDE2"));
    await reg.parseAsync();
    const before = field(reg);
    expect((before.getComponentByName("FIELD") as CharacterType).getLength()).to.equal(20);

    reg.updateFile(dataElement("ZDE", 30));
    await reg.parseAsync();
    expect(field(reg)).to.equal(before);
  });

  it("an object changed without the registry still resolves its own type again", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), dataElement("ZDE2", 20), table("ZTAB", "ZDE")]);
    await reg.parseAsync();
    const tabl = reg.getObject("TABL", "ZTAB") as Table;
    expect((field(reg).getComponentByName("FIELD") as CharacterType).getLength()).to.equal(10);

    tabl.updateFile(table("ZTAB", "ZDE2"));
    expect((field(reg).getComponentByName("FIELD") as CharacterType).getLength()).to.equal(20);
  });

  it("objects using each other are cleared once", async () => {
    const reg = new Registry().addFiles([dataElement("ZDE", 10), table("ZTAB", "ZDE"), table("ZTAB2", "ZDE")]);
    await reg.parseAsync();
    const ztab = reg.getObject("TABL", "ZTAB")!;
    const ztab2 = reg.getObject("TABL", "ZTAB2")!;
    // eg. tables including each other
    reg.getDDICReferences().addUsing(ztab, {object: ztab2});
    reg.getDDICReferences().addUsing(ztab2, {object: ztab});

    reg.updateFile(dataElement("ZDE", 20));
    await reg.parseAsync();
    expect((field(reg).getComponentByName("FIELD") as CharacterType).getLength()).to.equal(20);
  });

  it("a table with a missing data element is built again until the data element is added", async () => {
    const reg = new Registry().addFile(table("ZTAB", "ZMISSING"));
    await reg.parseAsync();
    expect(field(reg)).to.not.equal(field(reg));
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(UnknownType);

    reg.addFile(dataElement("ZMISSING", 7));
    await reg.parseAsync();
    expect(length(field(reg).getComponentByName("FIELD"))).to.equal(7);
    expect(field(reg)).to.equal(field(reg));
  });

  it("a table typed by a void data element is cached", async () => {
    const reg = new Registry().addFile(table("ZTAB", "MANDT"));
    await reg.parseAsync();
    expect(field(reg).getComponentByName("FIELD")).to.be.instanceOf(VoidType);
    expect(field(reg)).to.equal(field(reg));
  });

});
